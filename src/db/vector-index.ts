import type { Db } from "mongodb";

import { AppError } from "../errors/app-error.js";

export interface VectorIndexField {
  type: "vector" | "filter";
  path: string;
  numDimensions?: number;
  similarity?: "cosine";
}

export interface VectorIndexDefinition {
  fields: VectorIndexField[];
}

export function buildVectorIndexDefinition(dimensions: number): VectorIndexDefinition {
  if (!Number.isInteger(dimensions) || dimensions <= 0 || dimensions > 100_000) {
    throw new AppError({
      code: "INVALID_VECTOR_DIMENSIONS",
      message: "Vector dimensions must be a positive bounded integer",
      statusCode: 400
    });
  }
  return {
    fields: [
      {
        type: "vector",
        path: "embedding",
        numDimensions: dimensions,
        similarity: "cosine"
      },
      { type: "filter", path: "tenantId" },
      { type: "filter", path: "documentId" }
    ]
  };
}

function isCompatibleDefinition(value: unknown, dimensions: number): boolean {
  if (typeof value !== "object" || value === null || !Object.hasOwn(value, "fields")) {
    return false;
  }
  const fields = (value as { fields: unknown }).fields;
  if (!Array.isArray(fields)) {
    return false;
  }
  const vector = fields.find(
    (field) =>
      typeof field === "object" &&
      field !== null &&
      (field as { type?: unknown }).type === "vector" &&
      (field as { path?: unknown }).path === "embedding"
  ) as { numDimensions?: unknown; similarity?: unknown } | undefined;
  const filterPaths = new Set(
    fields
      .filter(
        (field) =>
          typeof field === "object" &&
          field !== null &&
          (field as { type?: unknown }).type === "filter"
      )
      .map((field) => (field as { path?: unknown }).path)
      .filter((path): path is string => typeof path === "string")
  );
  return (
    vector?.numDimensions === dimensions &&
    vector.similarity === "cosine" &&
    filterPaths.has("tenantId") &&
    filterPaths.has("documentId")
  );
}

export async function ensureVectorIndex(
  database: Db,
  indexName: string,
  dimensions: number
): Promise<"created" | "compatible"> {
  const collection = database.collection("chunks");
  const existing = await collection.listSearchIndexes(indexName).toArray();
  if (existing.length > 0) {
    const index = existing[0];
    const definition =
      index && typeof index === "object" && "latestDefinition" in index
        ? index.latestDefinition
        : index && typeof index === "object" && "definition" in index
          ? index.definition
          : undefined;
    if (!isCompatibleDefinition(definition, dimensions)) {
      throw new AppError({
        code: "VECTOR_INDEX_INCOMPATIBLE",
        message: "Existing vector index configuration is incompatible",
        statusCode: 409
      });
    }
    return "compatible";
  }

  await collection.createSearchIndex({
    name: indexName,
    type: "vectorSearch",
    definition: buildVectorIndexDefinition(dimensions)
  });
  return "created";
}
