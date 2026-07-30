import type { SupportedMimeType } from "../ingestion/file-validation.js";

export interface EmbeddingCompatibility {
  provider: string;
  model: string;
  version: number;
  dimensions?: number;
}

export interface EmbeddingChunk {
  id: string;
  tenantId: string;
  documentId: string;
  text: string;
  embedding?: number[];
  embeddingProvider?: string;
  embeddingModel?: string;
  embeddingDimensions?: number;
  embeddingVersion?: number;
}

export interface EmbeddingChunkScope {
  tenantId: string;
  documentId?: string;
}

export interface FindEmbeddingChunksOptions extends EmbeddingChunkScope {
  compatibility: EmbeddingCompatibility;
  force: boolean;
  limit: number;
  afterId?: string;
}

export interface ChunkEmbeddingUpdate {
  chunkId: string;
  documentId: string;
  embedding: number[];
  provider: string;
  model: string;
  dimensions: number;
  version: number;
  embeddedAt: Date;
}

export interface SemanticSearchOptions {
  tenantId: string;
  queryVector: number[];
  topK: number;
  indexName: string;
  documentIds?: string[];
}

export interface SemanticSearchRecord {
  chunkId: string;
  documentId: string;
  text: string;
  score: number;
  chunkIndex: number;
  pageNumber: number | null;
  lineStart?: number;
  lineEnd?: number;
  source: {
    fileName: string;
    mimeType: SupportedMimeType;
  };
}

export class VectorIndexUnavailableError extends Error {
  public constructor() {
    super("Vector search index is unavailable");
    this.name = "VectorIndexUnavailableError";
  }
}

export interface EmbeddingRepository {
  countChunks(scope: EmbeddingChunkScope): Promise<number>;
  countChunksRequiringEmbedding(
    scope: EmbeddingChunkScope,
    compatibility: EmbeddingCompatibility,
    force: boolean
  ): Promise<number>;
  findChunksRequiringEmbedding(options: FindEmbeddingChunksOptions): Promise<EmbeddingChunk[]>;
  updateChunkEmbeddings(
    tenantId: string,
    updates: ChunkEmbeddingUpdate[]
  ): Promise<number>;
  semanticSearch(options: SemanticSearchOptions): Promise<SemanticSearchRecord[]>;
}
