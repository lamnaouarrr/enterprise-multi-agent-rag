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

  await database.collection("conversations").createIndexes([
    {
      key: { tenantId: 1, updatedAt: -1 },
      name: "tenant_conversation_updated_at"
    }
  ]);

  await database.collection("messages").createIndexes([
    {
      key: { tenantId: 1, conversationId: 1, createdAt: 1 },
      name: "tenant_conversation_messages"
    }
  ]);

  await database.collection("agent_runs").createIndexes([
    {
      key: { tenantId: 1, createdAt: -1 },
      name: "tenant_agent_runs_created_at"
    },
    {
      key: { tenantId: 1, conversationId: 1, createdAt: -1 },
      name: "tenant_conversation_agent_runs"
    }
  ]);

  await database.collection("tenant_api_keys").createIndexes([
    {
      key: { tenantId: 1, keyHash: 1 },
      name: "tenant_api_key_hash_unique",
      unique: true
    },
    {
      key: { tenantId: 1, active: 1 },
      name: "tenant_active_api_keys"
    }
  ]);
}
