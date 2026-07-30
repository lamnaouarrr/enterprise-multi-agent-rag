import type { Db } from "mongodb";

import {
  buildVectorIndexDefinition,
  ensureVectorIndex
} from "../../src/db/vector-index.js";

function databaseWith(options: { indexes?: unknown[] }) {
  const createSearchIndex = vi.fn().mockResolvedValue("chunks_vector_index");
  const listSearchIndexes = vi.fn().mockReturnValue({
    toArray: vi.fn().mockResolvedValue(options.indexes ?? [])
  });
  const collection = { createSearchIndex, listSearchIndexes };
  const database = {
    collection: vi.fn().mockReturnValue(collection)
  } as unknown as Db;
  return { database, createSearchIndex, listSearchIndexes };
}

describe("explicit vector index management", () => {
  it("builds the required vector and tenant/document filter fields", () => {
    expect(buildVectorIndexDefinition(768)).toEqual({
      fields: [
        {
          type: "vector",
          path: "embedding",
          numDimensions: 768,
          similarity: "cosine"
        },
        { type: "filter", path: "tenantId" },
        { type: "filter", path: "documentId" }
      ]
    });
  });

  it("creates an absent index with verified dimensions", async () => {
    const { database, createSearchIndex } = databaseWith({});
    await expect(ensureVectorIndex(database, "chunks_vector_index", 768)).resolves.toBe(
      "created"
    );
    expect(createSearchIndex).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "chunks_vector_index",
        type: "vectorSearch",
        definition: buildVectorIndexDefinition(768)
      })
    );
  });

  it("leaves a compatible existing index unchanged", async () => {
    const { database, createSearchIndex } = databaseWith({
      indexes: [{ latestDefinition: buildVectorIndexDefinition(768) }]
    });
    await expect(ensureVectorIndex(database, "chunks_vector_index", 768)).resolves.toBe(
      "compatible"
    );
    expect(createSearchIndex).not.toHaveBeenCalled();
  });

  it("rejects an incompatible index without deleting or replacing it", async () => {
    const { database, createSearchIndex } = databaseWith({
      indexes: [{ latestDefinition: buildVectorIndexDefinition(384) }]
    });
    await expect(ensureVectorIndex(database, "chunks_vector_index", 768)).rejects.toMatchObject({
      code: "VECTOR_INDEX_INCOMPATIBLE"
    });
    expect(createSearchIndex).not.toHaveBeenCalled();
    expect(Object.hasOwn(database as object, "dropSearchIndex")).toBe(false);
  });
});
