import { ObjectId } from "mongodb";

import type {
  ChunkEmbeddingUpdate,
  EmbeddingChunk,
  EmbeddingChunkScope,
  EmbeddingCompatibility,
  EmbeddingRepository,
  FindEmbeddingChunksOptions,
  SemanticSearchOptions,
  SemanticSearchRecord
} from "../../src/embeddings/embedding.repository.js";
import type { SupportedMimeType } from "../../src/ingestion/file-validation.js";

interface StoredChunk extends EmbeddingChunk {
  chunkIndex: number;
  pageNumber: number | null;
  lineStart?: number;
  lineEnd?: number;
  source: {
    fileName: string;
    mimeType: SupportedMimeType;
  };
  embeddedAt?: Date;
}

function compatible(chunk: StoredChunk, compatibility: EmbeddingCompatibility): boolean {
  return (
    Array.isArray(chunk.embedding) &&
    chunk.embedding.length > 0 &&
    chunk.embeddingProvider === compatibility.provider &&
    chunk.embeddingModel === compatibility.model &&
    chunk.embeddingVersion === compatibility.version &&
    (compatibility.dimensions === undefined ||
      chunk.embeddingDimensions === compatibility.dimensions)
  );
}

function cosine(left: number[], right: number[]): number {
  const dot = left.reduce((total, value, index) => total + value * (right[index] ?? 0), 0);
  const leftMagnitude = Math.sqrt(left.reduce((total, value) => total + value * value, 0));
  const rightMagnitude = Math.sqrt(right.reduce((total, value) => total + value * value, 0));
  return leftMagnitude && rightMagnitude ? dot / (leftMagnitude * rightMagnitude) : 0;
}

export class InMemoryEmbeddingRepository implements EmbeddingRepository {
  public readonly chunks: StoredChunk[] = [];
  public updateBatchSizes: number[] = [];
  public lastSearchOptions: SemanticSearchOptions | undefined;

  public addChunk(options: {
    tenantId: string;
    documentId?: string;
    text: string;
    embedding?: number[];
    embeddingProvider?: string;
    embeddingModel?: string;
    embeddingDimensions?: number;
    embeddingVersion?: number;
  }): StoredChunk {
    const chunk: StoredChunk = {
      id: new ObjectId().toHexString(),
      tenantId: options.tenantId,
      documentId: options.documentId ?? new ObjectId().toHexString(),
      text: options.text,
      chunkIndex: this.chunks.length,
      pageNumber: null,
      lineStart: 1,
      lineEnd: 1,
      source: { fileName: "fixture.txt", mimeType: "text/plain" },
      ...(options.embedding ? { embedding: [...options.embedding] } : {}),
      ...(options.embeddingProvider ? { embeddingProvider: options.embeddingProvider } : {}),
      ...(options.embeddingModel ? { embeddingModel: options.embeddingModel } : {}),
      ...(options.embeddingDimensions
        ? { embeddingDimensions: options.embeddingDimensions }
        : {}),
      ...(options.embeddingVersion ? { embeddingVersion: options.embeddingVersion } : {})
    };
    this.chunks.push(chunk);
    return chunk;
  }

  private scoped(scope: EmbeddingChunkScope): StoredChunk[] {
    return this.chunks.filter(
      (chunk) =>
        chunk.tenantId === scope.tenantId &&
        (scope.documentId === undefined || chunk.documentId === scope.documentId)
    );
  }

  public countChunks(scope: EmbeddingChunkScope): Promise<number> {
    return Promise.resolve(this.scoped(scope).length);
  }

  public countChunksRequiringEmbedding(
    scope: EmbeddingChunkScope,
    compatibility: EmbeddingCompatibility,
    force: boolean
  ): Promise<number> {
    return Promise.resolve(
      this.scoped(scope).filter((chunk) => force || !compatible(chunk, compatibility)).length
    );
  }

  public findChunksRequiringEmbedding(
    options: FindEmbeddingChunksOptions
  ): Promise<EmbeddingChunk[]> {
    return Promise.resolve(
      this.scoped(options)
        .filter(
          (chunk) =>
            (options.afterId === undefined || chunk.id > options.afterId) &&
            (options.force || !compatible(chunk, options.compatibility))
        )
        .sort((left, right) => left.id.localeCompare(right.id))
        .slice(0, options.limit)
    );
  }

  public updateChunkEmbeddings(
    tenantId: string,
    updates: ChunkEmbeddingUpdate[]
  ): Promise<number> {
    this.updateBatchSizes.push(updates.length);
    let updated = 0;
    for (const update of updates) {
      const chunk = this.chunks.find(
        (candidate) =>
          candidate.id === update.chunkId &&
          candidate.documentId === update.documentId &&
          candidate.tenantId === tenantId
      );
      if (chunk) {
        chunk.embedding = [...update.embedding];
        chunk.embeddingProvider = update.provider;
        chunk.embeddingModel = update.model;
        chunk.embeddingDimensions = update.dimensions;
        chunk.embeddingVersion = update.version;
        chunk.embeddedAt = update.embeddedAt;
        updated += 1;
      }
    }
    return Promise.resolve(updated);
  }

  public semanticSearch(options: SemanticSearchOptions): Promise<SemanticSearchRecord[]> {
    this.lastSearchOptions = options;
    const allowedDocuments = new Set(options.documentIds ?? []);
    const results = this.chunks
      .filter(
        (chunk) =>
          chunk.tenantId === options.tenantId &&
          chunk.embedding &&
          (allowedDocuments.size === 0 || allowedDocuments.has(chunk.documentId))
      )
      .map((chunk) => ({
        chunkId: chunk.id,
        documentId: chunk.documentId,
        text: chunk.text,
        score: cosine(options.queryVector, chunk.embedding ?? []),
        chunkIndex: chunk.chunkIndex,
        pageNumber: chunk.pageNumber,
        ...(chunk.lineStart === undefined ? {} : { lineStart: chunk.lineStart }),
        ...(chunk.lineEnd === undefined ? {} : { lineEnd: chunk.lineEnd }),
        source: chunk.source
      }))
      .sort((left, right) => right.score - left.score)
      .slice(0, options.topK);
    return Promise.resolve(results);
  }
}
