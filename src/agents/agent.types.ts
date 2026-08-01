import type { StoredCitation } from "../conversations/conversation.types.js";

export type AgentNodeName = "supervisor" | "retrieval" | "writer" | "reviewer";

export interface AgentNodeTrace {
  node: AgentNodeName;
  attempt: number;
  status: "completed" | "failed";
  durationMs: number;
  timestamp: Date;
}

export interface AgentRunRecord {
  id: string;
  tenantId: string;
  conversationId: string;
  status: "completed" | "failed";
  provider: string;
  model: string;
  retrievalAttempts: number;
  traces: AgentNodeTrace[];
  createdAt: Date;
  completedAt: Date;
}

export type SaveAgentRunInput = Omit<AgentRunRecord, "id">;

export interface MultiAgentRunOptions {
  tenantId: string;
  conversationId?: string;
  message: string;
  documentIds: string[];
  topK: number;
  signal?: AbortSignal;
}

export interface MultiAgentResponse {
  runId: string;
  conversationId: string;
  answer: string;
  citations: StoredCitation[];
  insufficientEvidence: boolean;
  metadata: {
    provider: string;
    model: string;
    retrievalAttempts: number;
    latencyMs: number;
    traces: AgentNodeTrace[];
  };
}
