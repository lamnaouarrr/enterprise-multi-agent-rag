import type { Db } from "mongodb";

export async function initializeDocumentIndexes(database: Db): Promise<void> {
  await database.collection("documents").createIndexes([
    {
      key: { tenantId: 1, checksumSha256: 1 },
      name: "tenant_checksum_unique",
      unique: true
    },
    {
      key: { tenantId: 1, createdAt: -1 },
      name: "tenant_created_at"
    },
    {
      key: { tenantId: 1, status: 1, createdAt: -1 },
      name: "tenant_status_created_at"
    }
  ]);

  await database.collection("chunks").createIndexes([
    {
      key: { documentId: 1, chunkIndex: 1 },
      name: "document_chunk_unique",
      unique: true
    },
    {
      key: { tenantId: 1, documentId: 1 },
      name: "tenant_document"
    }
  ]);
}
