import { env } from "../config/env.js";
import {
  VectorIndexUnavailableError,
  type EmbeddingRepository
} from "../embeddings/embedding.repository.js";
import type { EmbeddingProvider } from "../embeddings/embedding.types.js";
import { validateVectors } from "../embeddings/embedding-validation.js";
import { RepositoryUnavailableError } from "../documents/document.repository.js";
import { AppError } from "../errors/app-error.js";
import type { RetrievalResponse, RetrievalSearchOptions } from "./retrieval.types.js";

export class RetrievalService {
  public constructor(
    private readonly repository: EmbeddingRepository,
    private readonly provider: EmbeddingProvider,
    private readonly indexName = env.mongodbVectorIndex
  ) {}

  public async search(options: RetrievalSearchOptions): Promise<RetrievalResponse> {
    if (
      !/^[A-Za-z0-9_.-]{1,100}$/.test(options.tenantId) ||
      !options.query.trim() ||
      options.query.length > 2_000 ||
      !Number.isInteger(options.topK) ||
      options.topK < 1 ||
      options.topK > env.retrievalMaxTopK ||
      options.documentIds.length > 20 ||
      options.documentIds.some((id) => !/^[a-fA-F0-9]{24}$/.test(id))
    ) {
      throw new AppError({
        code: "INVALID_RETRIEVAL_REQUEST",
        message: "Retrieval request is invalid",
        statusCode: 400
      });
    }

    let vector: number[];
    try {
      vector = await this.provider.embedQuery(options.query);
      validateVectors([vector], 1);
    } catch (error) {
      if (error instanceof AppError && error.statusCode === 400) {
        throw error;
      }
      throw new AppError({
        code: "EMBEDDING_PROVIDER_UNAVAILABLE",
        message: "Local embedding provider is unavailable",
        statusCode: 503
      });
    }

    try {
      const results = await this.repository.semanticSearch({
        tenantId: options.tenantId,
        queryVector: vector,
        topK: options.topK,
        indexName: this.indexName,
        ...(options.documentIds.length ? { documentIds: options.documentIds } : {})
      });
      return {
        query: options.query,
        provider: this.provider.providerName,
        model: this.provider.modelName,
        results
      };
    } catch (error) {
      if (error instanceof RepositoryUnavailableError) {
        throw new AppError({
          code: "DATABASE_NOT_READY",
          message: "Document database is unavailable",
          statusCode: 503
        });
      }
      if (error instanceof VectorIndexUnavailableError) {
        throw new AppError({
          code: "VECTOR_INDEX_UNAVAILABLE",
          message: "Vector search index is unavailable",
          statusCode: 503
        });
      }
      throw new AppError({
        code: "DATABASE_NOT_READY",
        message: "Document database is unavailable",
        statusCode: 503
      });
    }
  }
}
