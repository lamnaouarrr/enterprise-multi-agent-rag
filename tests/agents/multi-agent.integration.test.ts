import { ObjectId } from "mongodb";
import request from "supertest";

import { createApp } from "../../src/app.js";
import type { EvidenceRetriever } from "../../src/rag/rag.service.js";
import type { RetrievalResponse, RetrievalSearchOptions } from "../../src/retrieval/retrieval.types.js";
import { FakeChatProvider } from "../support/fake-chat-provider.js";
import { FakeEmbeddingProvider } from "../support/fake-embedding-provider.js";
import { InMemoryAgentRunRepository } from "../support/in-memory-agent-run.repository.js";
import { InMemoryConversationRepository } from "../support/in-memory-conversation.repository.js";
import { InMemoryEmbeddingRepository } from "../support/in-memory-embedding.repository.js";

class IntegrationRetriever implements EvidenceRetriever {
  public search(options: RetrievalSearchOptions): Promise<RetrievalResponse> {
    return Promise.resolve({
      query: options.query,
      provider: "fake",
      model: "fake",
      results: [
        {
          chunkId: new ObjectId().toHexString(),
          documentId: new ObjectId().toHexString(),
          text: "Annual leave is 24 working days.",
          score: 0.91,
          chunkIndex: 0,
          pageNumber: null,
          source: { fileName: "policy.txt", mimeType: "text/plain" }
        }
      ]
    });
  }
}

function setup() {
  const chat = new FakeChatProvider();
  chat.responses = [
    JSON.stringify({ route: "retrieve", retrievalQuery: "annual leave" }),
    JSON.stringify({ answer: "24 working days", citations: [{ evidenceId: "E1" }], insufficientEvidence: false }),
    JSON.stringify({ verdict: "approved", retryQuery: "", feedback: "" })
  ];
  const runs = new InMemoryAgentRunRepository();
  const app = createApp({
    chatProvider: chat,
    conversationRepository: new InMemoryConversationRepository(),
    agentRunRepository: runs,
    evidenceRetriever: new IntegrationRetriever(),
    embeddingProvider: new FakeEmbeddingProvider(),
    embeddingRepository: new InMemoryEmbeddingRepository()
  });
  return { app, runs };
}

interface AgentBody {
  runId: string;
  answer: string;
  citations: unknown[];
  requestId: string;
  metadata: { retrievalAttempts: number; traces: Array<{ node: string }> };
}

describe("multi-agent API", () => {
  it("requires a tenant and validates the body", async () => {
    const { app } = setup();
    await request(app).post("/api/v1/agent-runs").send({ message: "question" }).expect(400);
    await request(app)
      .post("/api/v1/agent-runs")
      .set("x-tenant-id", "tenant-a")
      .send({ message: "" })
      .expect(400);
  });

  it("returns the controlled workflow result and sanitized traces", async () => {
    const { app, runs } = setup();
    const response = await request(app)
      .post("/api/v1/agent-runs")
      .set("x-tenant-id", "tenant-a")
      .set("x-request-id", "agent-run-request")
      .send({ message: "How much annual leave?", documentIds: [], topK: 5 })
      .expect(200);
    const body = response.body as AgentBody;
    expect(body.answer).toContain("24");
    expect(body.citations).toHaveLength(1);
    expect(body.requestId).toBe("agent-run-request");
    expect(body.metadata.retrievalAttempts).toBe(1);
    expect(body.metadata.traces.map((trace) => trace.node)).toEqual([
      "supervisor",
      "retrieval",
      "writer",
      "reviewer"
    ]);
    expect(JSON.stringify(body)).not.toContain("embedding");
    expect(JSON.stringify(body)).not.toContain("systemPrompt");
    expect(runs.runs[0]?.id).toBe(body.runId);
  });
});
