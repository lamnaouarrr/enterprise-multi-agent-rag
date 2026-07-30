import { RetrievalService } from "../../src/retrieval/retrieval.service.js";
import { FakeEmbeddingProvider } from "../support/fake-embedding-provider.js";
import { InMemoryEmbeddingRepository } from "../support/in-memory-embedding.repository.js";

describe("semantic retrieval service", () => {
  it("embeds the query and returns scored source metadata without vectors", async () => {
    const repository = new InMemoryEmbeddingRepository();
    const provider = new FakeEmbeddingProvider();
    repository.addChunk({
      tenantId: "tenant-a",
      text: "annual leave policy",
      embedding: provider.vectorFor("annual leave policy")
    });
    const service = new RetrievalService(repository, provider, "test-index");

    const result = await service.search({
      tenantId: "tenant-a",
      query: "annual leave policy",
      topK: 5,
      documentIds: []
    });

    expect(provider.queryCalls).toEqual(["annual leave policy"]);
    expect(typeof result.results[0]?.score).toBe("number");
    expect(result.results[0]).toMatchObject({
      source: { fileName: "fixture.txt", mimeType: "text/plain" }
    });
    expect(JSON.stringify(result)).not.toContain("embedding");
    expect(repository.lastSearchOptions).toMatchObject({ tenantId: "tenant-a", topK: 5 });
  });

  it("enforces tenant scope", async () => {
    const repository = new InMemoryEmbeddingRepository();
    const provider = new FakeEmbeddingProvider();
    repository.addChunk({
      tenantId: "tenant-a",
      text: "tenant a",
      embedding: provider.vectorFor("query")
    });
    repository.addChunk({
      tenantId: "tenant-b",
      text: "tenant b",
      embedding: provider.vectorFor("query")
    });
    const result = await new RetrievalService(repository, provider).search({
      tenantId: "tenant-a",
      query: "query",
      topK: 5,
      documentIds: []
    });

    expect(result.results.map((item) => item.text)).toEqual(["tenant a"]);
  });

  it("applies document filtering", async () => {
    const repository = new InMemoryEmbeddingRepository();
    const provider = new FakeEmbeddingProvider();
    const selected = repository.addChunk({
      tenantId: "tenant-a",
      text: "selected",
      embedding: provider.vectorFor("query")
    });
    repository.addChunk({
      tenantId: "tenant-a",
      text: "other",
      embedding: provider.vectorFor("query")
    });
    const result = await new RetrievalService(repository, provider).search({
      tenantId: "tenant-a",
      query: "query",
      topK: 5,
      documentIds: [selected.documentId]
    });

    expect(result.results.map((item) => item.text)).toEqual(["selected"]);
    expect(repository.lastSearchOptions?.documentIds).toEqual([selected.documentId]);
  });
});
