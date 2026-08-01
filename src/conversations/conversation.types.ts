export interface ConversationRecord {
  id: string;
  tenantId: string;
  title: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface StoredCitation {
  evidenceId: string;
  chunkId: string;
  documentId: string;
  fileName: string;
  pageNumber: number | null;
  lineStart?: number;
  lineEnd?: number;
  excerpt: string;
  score: number;
}

export interface ConversationMessage {
  id: string;
  conversationId: string;
  tenantId: string;
  role: "user" | "assistant";
  content: string;
  citations?: StoredCitation[];
  provider?: string;
  model?: string;
  retrievalCount?: number;
  latencyMs?: number;
  createdAt: Date;
}

export interface SaveExchangeInput {
  tenantId: string;
  conversationId?: string;
  title: string;
  userContent: string;
  assistantContent: string;
  citations: StoredCitation[];
  provider: string;
  model: string;
  retrievalCount: number;
  latencyMs: number;
  createdAt: Date;
}
