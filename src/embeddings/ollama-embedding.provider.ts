import { AppError } from "../errors/app-error.js";
import { validateVectors } from "./embedding-validation.js";
import type {
  EmbeddingBatchResult,
  EmbeddingHealthResult,
  EmbeddingProvider
} from "./embedding.types.js";

export interface OllamaEmbeddingProviderOptions {
  baseUrl: string;
  model: string;
  timeoutMs: number;
  maxRetries: number;
  fetchImplementation?: typeof fetch;
}

function providerUnavailable(message: string): AppError {
  return new AppError({
    code: "EMBEDDING_PROVIDER_UNAVAILABLE",
    message,
    statusCode: 503
  });
}

export class OllamaEmbeddingProvider implements EmbeddingProvider {
  public readonly providerName = "ollama";
  public readonly modelName: string;
  private readonly fetchImplementation: typeof fetch;

  public constructor(private readonly options: OllamaEmbeddingProviderOptions) {
    this.modelName = options.model;
    this.fetchImplementation = options.fetchImplementation ?? fetch;
  }

  private async requestEmbeddings(texts: string[]): Promise<EmbeddingBatchResult> {
    if (texts.length === 0 || texts.some((text) => !text.trim())) {
      throw new AppError({
        code: "INVALID_EMBEDDING_INPUT",
        message: "Embedding input must contain non-empty text",
        statusCode: 400
      });
    }

    let lastTransientFailure: AppError | undefined;
    for (let attempt = 0; attempt <= this.options.maxRetries; attempt += 1) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), this.options.timeoutMs);

      try {
        const response = await this.fetchImplementation(`${this.options.baseUrl}/api/embed`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ model: this.modelName, input: texts }),
          signal: controller.signal
        });

        if (!response.ok) {
          const transient = response.status === 408 || response.status === 429 || response.status >= 500;
          const failure = providerUnavailable(
            transient
              ? "Local embedding provider is temporarily unavailable"
              : "Local embedding provider rejected the request"
          );
          if (transient && attempt < this.options.maxRetries) {
            lastTransientFailure = failure;
            continue;
          }
          throw failure;
        }

        const payload: unknown = await response.json();
        if (
          typeof payload !== "object" ||
          payload === null ||
          !Object.hasOwn(payload, "embeddings")
        ) {
          throw providerUnavailable("Local embedding provider returned a malformed response");
        }
        const vectors = validateVectors(
          (payload as { embeddings: unknown }).embeddings,
          texts.length
        );
        return {
          vectors: vectors.vectors,
          dimensions: vectors.dimensions,
          provider: this.providerName,
          model: this.modelName
        };
      } catch (error) {
        if (error instanceof AppError) {
          throw error;
        }
        const failure = providerUnavailable(
          error instanceof DOMException && error.name === "AbortError"
            ? "Local embedding provider request timed out"
            : "Local embedding provider could not be reached"
        );
        if (attempt < this.options.maxRetries) {
          lastTransientFailure = failure;
          continue;
        }
        throw failure;
      } finally {
        clearTimeout(timeout);
      }
    }

    throw lastTransientFailure ?? providerUnavailable("Local embedding provider is unavailable");
  }

  public embedDocuments(texts: string[]): Promise<EmbeddingBatchResult> {
    return this.requestEmbeddings(texts);
  }

  public async embedQuery(text: string): Promise<number[]> {
    const result = await this.requestEmbeddings([text]);
    return result.vectors[0] ?? [];
  }

  public async healthCheck(): Promise<EmbeddingHealthResult> {
    try {
      const response = await this.fetchImplementation(`${this.options.baseUrl}/api/tags`, {
        signal: AbortSignal.timeout(this.options.timeoutMs)
      });
      if (response.ok) {
        const payload: unknown = await response.json();
        if (
          typeof payload === "object" &&
          payload !== null &&
          Object.hasOwn(payload, "models") &&
          Array.isArray((payload as { models: unknown }).models)
        ) {
          const available = (payload as { models: Array<{ name?: unknown }> }).models.some(
            (model) =>
              typeof model.name === "string" &&
              (model.name === this.modelName || model.name.startsWith(`${this.modelName}:`))
          );
          if (!available) {
            return {
              status: "unavailable",
              provider: this.providerName,
              model: this.modelName,
              dimensions: null,
              reason: "configured_model_not_available"
            };
          }
        }
      }

      const vector = await this.embedQuery("health");
      return {
        status: "ready",
        provider: this.providerName,
        model: this.modelName,
        dimensions: vector.length
      };
    } catch {
      return {
        status: "unavailable",
        provider: this.providerName,
        model: this.modelName,
        dimensions: null,
        reason: "provider_unavailable"
      };
    }
  }
}
