import type { SemanticSearchRecord } from "../embeddings/embedding.repository.js";

export interface RetrievalSearchOptions {
  tenantId: string;
  query: string;
  topK: number;
  documentIds: string[];
}

export interface RetrievalResponse {
  query: string;
  provider: string;
  model: string;
  results: SemanticSearchRecord[];
}
