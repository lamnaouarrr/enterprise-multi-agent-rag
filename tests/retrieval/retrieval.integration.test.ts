import request from "supertest";

import { createApp } from "../../src/app.js";
import { RepositoryUnavailableError } from "../../src/documents/document.repository.js";
import { VectorIndexUnavailableError } from "../../src/embeddings/embedding.repository.js";
import { FakeEmbeddingProvider } from "../support/fake-embedding-provider.js";
import { InMemoryEmbeddingRepository } from "../support/in-memory-embedding.repository.js";

interface ErrorBody {
  error: {
    code: string;
    requestId: string;
  };
}

interface SearchBody {
  provider: string;
  model: string;
  requestId: string;
  results: Array<{
    text: string;
  }>;
}

function setup() {
  const repository = new InMemoryEmbeddingRepository();
  const provider = new FakeEmbeddingProvider();
  const app = createApp({ embeddingRepository: repository, embeddingProvider: provider });
  return { repository, provider, app };
}

describe("retrieval API", () => {
  it("rejects a missing tenant header", async () => {
    const { app } = setup();
    const response = await request(app)
      .post("/api/v1/retrieval/search")
      .send({ query: "policy" })
      .expect(400);
    expect((response.body as ErrorBody).error.code).toBe("TENANT_ID_REQUIRED");
  });

  it("returns tenant-scoped evidence with request ID and no vectors", async () => {
    const { app, repository, provider } = setup();
    repository.addChunk({
      tenantId: "tenant-a",
      text: "Annual leave is twenty days.",
      embedding: provider.vectorFor("annual leave")
    });
    repository.addChunk({
      tenantId: "tenant-b",
      text: "Other tenant evidence.",
      embedding: provider.vectorFor("annual leave")
    });
    const response = await request(app)
      .post("/api/v1/retrieval/search")
      .set("x-tenant-id", "tenant-a")
      .set("x-request-id", "retrieval-test-id")
      .send({ query: "annual leave", topK: 5, documentIds: [] })
      .expect(200);
    const body = response.body as SearchBody;

    expect(body).toMatchObject({
      provider: "fake",
      model: "deterministic-test-model",
      requestId: "retrieval-test-id"
    });
    expect(body.results).toHaveLength(1);
    expect(body.results[0]?.text).toBe("Annual leave is twenty days.");
    expect(JSON.stringify(body)).not.toContain("embedding");
    expect(response.headers["x-request-id"]).toBe("retrieval-test-id");
  });

  it("rejects empty queries, excessive top-k, and malformed document IDs", async () => {
    const { app } = setup();
    const requests = [
      { query: "" },
      { query: "policy", topK: 21 },
      { query: "policy", documentIds: ["not-an-object-id"] }
    ];
    for (const body of requests) {
      const response = await request(app)
        .post("/api/v1/retrieval/search")
        .set("x-tenant-id", "tenant-a")
        .send(body)
        .expect(400);
      expect((response.body as ErrorBody).error.code).toBe("INVALID_RETRIEVAL_REQUEST");
    }
  });

  it("returns 503 when MongoDB is unavailable", async () => {
    const { app, repository } = setup();
    vi.spyOn(repository, "semanticSearch").mockRejectedValueOnce(
      new RepositoryUnavailableError()
    );
    const response = await request(app)
      .post("/api/v1/retrieval/search")
      .set("x-tenant-id", "tenant-a")
      .send({ query: "policy" })
      .expect(503);
    expect((response.body as ErrorBody).error.code).toBe("DATABASE_NOT_READY");
  });

  it("returns 503 when Ollama is unavailable", async () => {
    const { app, provider } = setup();
    provider.unavailable = true;
    const response = await request(app)
      .post("/api/v1/retrieval/search")
      .set("x-tenant-id", "tenant-a")
      .send({ query: "policy" })
      .expect(503);
    expect((response.body as ErrorBody).error.code).toBe(
      "EMBEDDING_PROVIDER_UNAVAILABLE"
    );
  });

  it("returns 503 when the vector index is unavailable", async () => {
    const { app, repository } = setup();
    vi.spyOn(repository, "semanticSearch").mockRejectedValueOnce(
      new VectorIndexUnavailableError()
    );
    const response = await request(app)
      .post("/api/v1/retrieval/search")
      .set("x-tenant-id", "tenant-a")
      .send({ query: "policy" })
      .expect(503);
    expect((response.body as ErrorBody).error.code).toBe("VECTOR_INDEX_UNAVAILABLE");
  });

  it("preserves health and unconfigured readiness behavior", async () => {
    const { app } = setup();
    await request(app).get("/health").expect(200);
    const readiness = await request(app).get("/ready").expect(503);
    expect(readiness.body).toMatchObject({ checks: { mongodb: "not_configured" } });
  });
});
