import { createApp } from "../../src/app.js";
import {
  EMBEDDING_VERSION,
  EmbeddingBackfillService
} from "../../src/embeddings/embedding-backfill.service.js";
import { FakeEmbeddingProvider } from "../support/fake-embedding-provider.js";
import { InMemoryEmbeddingRepository } from "../support/in-memory-embedding.repository.js";

function setup() {
  const repository = new InMemoryEmbeddingRepository();
  const provider = new FakeEmbeddingProvider();
  const service = new EmbeddingBackfillService(repository, provider);
  return { repository, provider, service };
}

describe("embedding backfill", () => {
  it("embeds unembedded chunks and stores provider metadata", async () => {
    const { repository, provider, service } = setup();
    repository.addChunk({ tenantId: "tenant-a", text: "first" });
    repository.addChunk({ tenantId: "tenant-a", text: "second" });

    const summary = await service.run({
      tenantId: "tenant-a",
      batchSize: 20,
      dryRun: false,
      force: false
    });

    expect(summary).toMatchObject({ scannedChunks: 2, embeddedChunks: 2, failedChunks: 0 });
    expect(repository.chunks[0]).toMatchObject({
      embedding: provider.vectorFor("first"),
      embeddingProvider: "fake",
      embeddingModel: "deterministic-test-model",
      embeddingDimensions: 3,
      embeddingVersion: EMBEDDING_VERSION
    });
  });

  it("skips compatible chunks by default", async () => {
    const { repository, provider, service } = setup();
    repository.addChunk({
      tenantId: "tenant-a",
      text: "already embedded",
      embedding: [1, 2, 3],
      embeddingProvider: provider.providerName,
      embeddingModel: provider.modelName,
      embeddingDimensions: 3,
      embeddingVersion: EMBEDDING_VERSION
    });

    const summary = await service.run({
      tenantId: "tenant-a",
      batchSize: 20,
      dryRun: false,
      force: false
    });

    expect(summary).toMatchObject({ embeddedChunks: 0, skippedChunks: 1 });
    expect(provider.documentCalls).toHaveLength(0);
  });

  it("force mode re-embeds compatible chunks", async () => {
    const { repository, provider, service } = setup();
    repository.addChunk({
      tenantId: "tenant-a",
      text: "force me",
      embedding: [9, 9, 9],
      embeddingProvider: provider.providerName,
      embeddingModel: provider.modelName,
      embeddingDimensions: 3,
      embeddingVersion: EMBEDDING_VERSION
    });

    const summary = await service.run({
      tenantId: "tenant-a",
      batchSize: 20,
      dryRun: false,
      force: true
    });

    expect(summary.embeddedChunks).toBe(1);
    expect(repository.chunks[0]?.embedding).toEqual(provider.vectorFor("force me"));
  });

  it("dry-run performs no provider call or update", async () => {
    const { repository, provider, service } = setup();
    repository.addChunk({ tenantId: "tenant-a", text: "dry" });

    const summary = await service.run({
      tenantId: "tenant-a",
      batchSize: 20,
      dryRun: true,
      force: false
    });

    expect(summary).toMatchObject({ scannedChunks: 1, embeddedChunks: 0 });
    expect(provider.healthCalls).toBe(0);
    expect(provider.documentCalls).toHaveLength(0);
    expect(repository.updateBatchSizes).toHaveLength(0);
  });

  it("enforces tenant scope", async () => {
    const { repository, service } = setup();
    repository.addChunk({ tenantId: "tenant-a", text: "allowed" });
    repository.addChunk({ tenantId: "tenant-b", text: "not allowed" });

    await service.run({
      tenantId: "tenant-a",
      batchSize: 20,
      dryRun: false,
      force: false
    });

    expect(repository.chunks[0]?.embedding).toBeDefined();
    expect(repository.chunks[1]?.embedding).toBeUndefined();
  });

  it("enforces document scope", async () => {
    const { repository, service } = setup();
    const selected = repository.addChunk({ tenantId: "tenant-a", text: "selected" });
    const other = repository.addChunk({ tenantId: "tenant-a", text: "other" });

    await service.run({
      tenantId: "tenant-a",
      documentId: selected.documentId,
      batchSize: 20,
      dryRun: false,
      force: false
    });

    expect(selected.embedding).toBeDefined();
    expect(other.embedding).toBeUndefined();
  });

  it("respects bounded batch limits", async () => {
    const { repository, provider, service } = setup();
    for (let index = 0; index < 5; index += 1) {
      repository.addChunk({ tenantId: "tenant-a", text: `chunk-${index}` });
    }

    const summary = await service.run({
      tenantId: "tenant-a",
      batchSize: 2,
      dryRun: false,
      force: false
    });

    expect(provider.documentCalls.map((batch) => batch.length)).toEqual([2, 2, 1]);
    expect(repository.updateBatchSizes).toEqual([2, 2, 1]);
    expect(summary.batches).toBe(3);
  });

  it("reports partial batch failures and continues", async () => {
    const { repository, provider, service } = setup();
    for (let index = 0; index < 4; index += 1) {
      repository.addChunk({ tenantId: "tenant-a", text: `chunk-${index}` });
    }
    provider.failDocumentCallNumbers.add(1);

    const summary = await service.run({
      tenantId: "tenant-a",
      batchSize: 2,
      dryRun: false,
      force: false
    });

    expect(summary).toMatchObject({ embeddedChunks: 2, failedChunks: 2, batches: 2 });
  });

  it("does not embed during app creation", () => {
    const repository = new InMemoryEmbeddingRepository();
    const provider = new FakeEmbeddingProvider();

    createApp({ embeddingRepository: repository, embeddingProvider: provider });

    expect(provider.healthCalls).toBe(0);
    expect(provider.documentCalls).toHaveLength(0);
    expect(provider.queryCalls).toHaveLength(0);
  });
});
