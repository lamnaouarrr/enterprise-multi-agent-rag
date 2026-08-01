import { ObjectId } from "mongodb";
import request from "supertest";

import { createApp } from "../../src/app.js";
import { AppError } from "../../src/errors/app-error.js";
import type { EvidenceRetriever } from "../../src/rag/rag.service.js";
import type { RetrievalResponse, RetrievalSearchOptions } from "../../src/retrieval/retrieval.types.js";
import { FakeChatProvider } from "../support/fake-chat-provider.js";
import { FakeEmbeddingProvider } from "../support/fake-embedding-provider.js";
import { InMemoryConversationRepository } from "../support/in-memory-conversation.repository.js";
import { InMemoryEmbeddingRepository } from "../support/in-memory-embedding.repository.js";

interface ErrorBody {
  error: { code: string };
}

interface RagBody {
  conversationId: string;
  answer: string;
  insufficientEvidence: boolean;
  citations: unknown[];
  metadata: { provider: string; model: string };
  requestId: string;
}

class ApiRetriever implements EvidenceRetriever {
  public unavailableCode: string | undefined;

  public search(options: RetrievalSearchOptions): Promise<RetrievalResponse> {
    if (this.unavailableCode) {
      return Promise.reject(
        new AppError({
          code: this.unavailableCode,
          message: "Dependency unavailable",
          statusCode: 503
        })
      );
    }
    return Promise.resolve({
      query: options.query,
      provider: "fake-embedding",
      model: "fake-model",
      results: [
        {
          chunkId: new ObjectId().toHexString(),
          documentId: new ObjectId().toHexString(),
          text: "Annual leave is 24 working days.",
          score: 0.9,
          chunkIndex: 0,
          pageNumber: null,
          lineStart: 1,
          lineEnd: 1,
          source: { fileName: "policy.txt", mimeType: "text/plain" }
        }
      ]
    });
  }
}

function setup() {
  const chatProvider = new FakeChatProvider();
  const conversationRepository = new InMemoryConversationRepository();
  const evidenceRetriever = new ApiRetriever();
  const app = createApp({
    chatProvider,
    conversationRepository,
    evidenceRetriever,
    embeddingProvider: new FakeEmbeddingProvider(),
    embeddingRepository: new InMemoryEmbeddingRepository()
  });
  return { app, chatProvider, conversationRepository, evidenceRetriever };
}

describe("RAG API", () => {
  it("rejects a missing tenant", async () => {
    const { app } = setup();
    const response = await request(app).post("/api/v1/chat").send({ message: "Policy?" }).expect(400);
    expect((response.body as ErrorBody).error.code).toBe("TENANT_ID_REQUIRED");
  });

  it("returns an answer, citations, metadata, and request ID without embeddings", async () => {
    const { app } = setup();
    const response = await request(app)
      .post("/api/v1/chat")
      .set("x-tenant-id", "tenant-a")
      .set("x-request-id", "rag-request-id")
      .send({ message: "How much annual leave?", documentIds: [], topK: 5 })
      .expect(200);
    const body = response.body as RagBody;
    expect(body.answer).toContain("24 working days");
    expect(body).toMatchObject({
      insufficientEvidence: false,
      requestId: "rag-request-id",
      metadata: { provider: "fake-chat", model: "deterministic-chat-model" }
    });
    expect(body.citations).toHaveLength(1);
    expect(JSON.stringify(body)).not.toContain("embedding");
    expect(response.headers["x-request-id"]).toBe("rag-request-id");
  });

  it("rejects invalid bodies and malformed conversation IDs", async () => {
    const { app } = setup();
    for (const body of [{ message: "" }, { message: "ok", topK: 11 }, { message: "ok", conversationId: "bad" }]) {
      const response = await request(app)
        .post("/api/v1/chat")
        .set("x-tenant-id", "tenant-a")
        .send(body)
        .expect(400);
      expect((response.body as ErrorBody).error.code).toBe("INVALID_CHAT_REQUEST");
    }
  });

  it("returns 404 for another tenant's conversation", async () => {
    const { app } = setup();
    const first = await request(app)
      .post("/api/v1/chat")
      .set("x-tenant-id", "tenant-a")
      .send({ message: "Policy?" })
      .expect(200);
    const firstBody = first.body as RagBody;
    const response = await request(app)
      .post("/api/v1/chat")
      .set("x-tenant-id", "tenant-b")
      .send({ message: "Continue", conversationId: firstBody.conversationId })
      .expect(404);
    expect((response.body as ErrorBody).error.code).toBe("CONVERSATION_NOT_FOUND");
  });

  it("returns 503 when Ollama chat is unavailable", async () => {
    const { app, chatProvider } = setup();
    chatProvider.unavailable = true;
    const response = await request(app)
      .post("/api/v1/chat")
      .set("x-tenant-id", "tenant-a")
      .send({ message: "Policy?" })
      .expect(503);
    expect((response.body as ErrorBody).error.code).toBe("CHAT_PROVIDER_UNAVAILABLE");
  });

  it.each(["DATABASE_NOT_READY", "VECTOR_INDEX_UNAVAILABLE"])(
    "returns 503 for %s retrieval failures",
    async (code) => {
      const { app, evidenceRetriever } = setup();
      evidenceRetriever.unavailableCode = code;
      const response = await request(app)
        .post("/api/v1/chat")
        .set("x-tenant-id", "tenant-a")
        .send({ message: "Policy?" })
        .expect(503);
      expect((response.body as ErrorBody).error.code).toBe(code);
    }
  );
});
