import { AppError } from "../errors/app-error.js";
import {
  validateBatchResult
} from "./embedding-validation.js";
import type {
  EmbeddingCompatibility,
  EmbeddingRepository
} from "./embedding.repository.js";
import type { EmbeddingProvider } from "./embedding.types.js";

export const EMBEDDING_VERSION = 1;

export interface EmbeddingBackfillOptions {
  tenantId: string;
  documentId?: string;
  batchSize: number;
  dryRun: boolean;
  force: boolean;
}

export interface EmbeddingBackfillSummary {
  scannedChunks: number;
  embeddedChunks: number;
  skippedChunks: number;
  failedChunks: number;
  batches: number;
  provider: string;
  model: string;
  dimensions: number | null;
  durationMs: number;
}

export class EmbeddingBackfillService {
  public constructor(
    private readonly repository: EmbeddingRepository,
    private readonly provider: EmbeddingProvider
  ) {}

  public async run(options: EmbeddingBackfillOptions): Promise<EmbeddingBackfillSummary> {
    const startedAt = Date.now();
    const scope = {
      tenantId: options.tenantId,
      ...(options.documentId ? { documentId: options.documentId } : {})
    };
    const totalChunks = await this.repository.countChunks(scope);
    let dimensions: number | undefined;

    if (!options.dryRun) {
      const health = await this.provider.healthCheck();
      if (health.status !== "ready" || !health.dimensions) {
        throw new AppError({
          code: "EMBEDDING_PROVIDER_UNAVAILABLE",
          message: "Local embedding provider or configured model is unavailable",
          statusCode: 503
        });
      }
      dimensions = health.dimensions;
    }

    const compatibility: EmbeddingCompatibility = {
      provider: this.provider.providerName,
      model: this.provider.modelName,
      version: EMBEDDING_VERSION,
      ...(dimensions ? { dimensions } : {})
    };
    const candidateCount = await this.repository.countChunksRequiringEmbedding(
      scope,
      compatibility,
      options.force
    );

    const summary: EmbeddingBackfillSummary = {
      scannedChunks: totalChunks,
      embeddedChunks: 0,
      skippedChunks: totalChunks - candidateCount,
      failedChunks: 0,
      batches: 0,
      provider: this.provider.providerName,
      model: this.provider.modelName,
      dimensions: dimensions ?? null,
      durationMs: 0
    };

    if (options.dryRun || candidateCount === 0) {
      summary.durationMs = Date.now() - startedAt;
      return summary;
    }

    let afterId: string | undefined;
    while (true) {
      const chunks = await this.repository.findChunksRequiringEmbedding({
        ...scope,
        compatibility,
        force: options.force,
        limit: options.batchSize,
        ...(afterId ? { afterId } : {})
      });
      if (chunks.length === 0) {
        break;
      }

      summary.batches += 1;
      afterId = chunks[chunks.length - 1]?.id;
      try {
        const result = validateBatchResult(
          await this.provider.embedDocuments(chunks.map((chunk) => chunk.text)),
          chunks.length
        );
        if (
          result.provider !== this.provider.providerName ||
          result.model !== this.provider.modelName
        ) {
          throw new AppError({
            code: "INVALID_EMBEDDING_RESPONSE",
            message: "Embedding provider metadata is inconsistent",
            statusCode: 503
          });
        }
        if (dimensions !== undefined && result.dimensions !== dimensions) {
          throw new AppError({
            code: "INVALID_EMBEDDING_RESPONSE",
            message: "Embedding dimensions changed during backfill",
            statusCode: 503
          });
        }
        dimensions = result.dimensions;
        summary.dimensions = dimensions;
        const embeddedAt = new Date();
        const updated = await this.repository.updateChunkEmbeddings(
          options.tenantId,
          chunks.map((chunk, index) => ({
            chunkId: chunk.id,
            documentId: chunk.documentId,
            embedding: result.vectors[index] ?? [],
            provider: result.provider,
            model: result.model,
            dimensions: result.dimensions,
            version: EMBEDDING_VERSION,
            embeddedAt
          }))
        );
        summary.embeddedChunks += updated;
        summary.failedChunks += chunks.length - updated;
      } catch {
        summary.failedChunks += chunks.length;
      }
    }

    summary.durationMs = Date.now() - startedAt;
    return summary;
  }
}
