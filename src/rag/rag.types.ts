import type { StoredCitation } from "../conversations/conversation.types.js";

export interface RagAskOptions {
  tenantId: string;
  conversationId?: string;
  message: string;
  documentIds: string[];
  topK: number;
  signal?: AbortSignal;
}

export interface RagResponse {
  conversationId: string;
  answer: string;
  citations: StoredCitation[];
  insufficientEvidence: boolean;
  metadata: {
    provider: string;
    model: string;
    retrievalCount: number;
    latencyMs: number;
    promptTokens?: number;
    completionTokens?: number;
  };
}
