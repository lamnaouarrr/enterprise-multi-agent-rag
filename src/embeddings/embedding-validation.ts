import { AppError } from "../errors/app-error.js";
import type { EmbeddingBatchResult } from "./embedding.types.js";

export function validateVectors(value: unknown, expectedCount?: number): {
  vectors: number[][];
  dimensions: number;
} {
  if (!Array.isArray(value) || (expectedCount !== undefined && value.length !== expectedCount)) {
    throw new AppError({
      code: "INVALID_EMBEDDING_RESPONSE",
      message: "Embedding provider returned an invalid vector count",
      statusCode: 503
    });
  }

  let dimensions: number | undefined;
  const vectors: number[][] = value.map((candidate: unknown) => {
    if (!Array.isArray(candidate) || candidate.length === 0) {
      throw new AppError({
        code: "INVALID_EMBEDDING_RESPONSE",
        message: "Embedding provider returned an invalid vector",
        statusCode: 503
      });
    }

    const vector: number[] = [];
    for (const entry of candidate as unknown[]) {
      if (typeof entry !== "number" || !Number.isFinite(entry)) {
        throw new AppError({
          code: "INVALID_EMBEDDING_RESPONSE",
          message: "Embedding provider returned an invalid vector",
          statusCode: 503
        });
      }
      vector.push(entry);
    }

    dimensions ??= vector.length;
    if (vector.length !== dimensions) {
      throw new AppError({
        code: "INVALID_EMBEDDING_RESPONSE",
        message: "Embedding provider returned inconsistent dimensions",
        statusCode: 503
      });
    }

    return vector;
  });

  if (!dimensions) {
    throw new AppError({
      code: "INVALID_EMBEDDING_RESPONSE",
      message: "Embedding provider returned no vectors",
      statusCode: 503
    });
  }

  return { vectors, dimensions };
}

export function validateBatchResult(
  result: EmbeddingBatchResult,
  expectedCount: number
): EmbeddingBatchResult {
  const validated = validateVectors(result.vectors, expectedCount);
  if (result.dimensions !== validated.dimensions) {
    throw new AppError({
      code: "INVALID_EMBEDDING_RESPONSE",
      message: "Embedding dimension metadata is inconsistent",
      statusCode: 503
    });
  }
  return { ...result, vectors: validated.vectors, dimensions: validated.dimensions };
}
