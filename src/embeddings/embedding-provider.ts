import { env } from "../config/env.js";
import { OllamaEmbeddingProvider } from "./ollama-embedding.provider.js";
import type { EmbeddingProvider } from "./embedding.types.js";

export function createEmbeddingProvider(): EmbeddingProvider {
  return new OllamaEmbeddingProvider({
    baseUrl: env.ollamaBaseUrl,
    model: env.ollamaEmbeddingModel,
    timeoutMs: env.ollamaRequestTimeoutMs,
    maxRetries: env.embeddingMaxRetries
  });
}
