export interface EmbeddingBatchResult {
  vectors: number[][];
  dimensions: number;
  provider: string;
  model: string;
}

export interface EmbeddingHealthResult {
  status: "ready" | "unavailable";
  provider: string;
  model: string;
  dimensions: number | null;
  reason?: string;
}

export interface EmbeddingProvider {
  readonly providerName: string;
  readonly modelName: string;
  embedDocuments(texts: string[]): Promise<EmbeddingBatchResult>;
  embedQuery(text: string): Promise<number[]>;
  healthCheck(): Promise<EmbeddingHealthResult>;
}
