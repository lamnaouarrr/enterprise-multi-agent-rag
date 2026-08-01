import { AppError } from "../errors/app-error.js";
import type {
  ChatGenerationRequest,
  ChatGenerationResult,
  ChatHealthResult,
  ChatProvider
} from "./chat.types.js";

export interface OllamaChatProviderOptions {
  baseUrl: string;
  model: string;
  timeoutMs: number;
  maxRetries: number;
  fetchImplementation?: typeof fetch;
}

interface OllamaChatPayload {
  message?: { content?: unknown };
  prompt_eval_count?: unknown;
  eval_count?: unknown;
  total_duration?: unknown;
}

const outputFormat = {
  type: "object",
  properties: {
    answer: { type: "string" },
    citations: {
      type: "array",
      items: {
        type: "object",
        properties: { evidenceId: { type: "string" } },
        required: ["evidenceId"]
      }
    },
    insufficientEvidence: { type: "boolean" }
  },
  required: ["answer", "citations", "insufficientEvidence"]
} as const;

function unavailable(message: string): AppError {
  return new AppError({
    code: "CHAT_PROVIDER_UNAVAILABLE",
    message,
    statusCode: 503
  });
}

function invalidResponse(): AppError {
  return new AppError({
    code: "CHAT_PROVIDER_RESPONSE_INVALID",
    message: "Local chat provider returned an invalid response",
    statusCode: 502,
    expose: true
  });
}

function optionalFiniteNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : undefined;
}

export class OllamaChatProvider implements ChatProvider {
  public readonly providerName = "ollama";
  public readonly modelName: string;
  private readonly fetchImplementation: typeof fetch;

  public constructor(private readonly options: OllamaChatProviderOptions) {
    this.modelName = options.model;
    this.fetchImplementation = options.fetchImplementation ?? fetch;
  }

  public async generate(request: ChatGenerationRequest): Promise<ChatGenerationResult> {
    if (!request.systemPrompt.trim() || !request.userPrompt.trim()) {
      throw new AppError({
        code: "INVALID_CHAT_INPUT",
        message: "Chat prompts must not be empty",
        statusCode: 400
      });
    }

    for (let attempt = 0; attempt <= this.options.maxRetries; attempt += 1) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), this.options.timeoutMs);
      const signal = request.signal
        ? AbortSignal.any([controller.signal, request.signal])
        : controller.signal;
      try {
        const response = await this.fetchImplementation(`${this.options.baseUrl}/api/chat`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            model: this.modelName,
            stream: false,
            think: false,
            format: request.jsonSchema ?? outputFormat,
            messages: [
              { role: "system", content: request.systemPrompt },
              ...request.history,
              { role: "user", content: request.userPrompt }
            ],
            options: { temperature: request.temperature }
          }),
          signal
        });

        if (!response.ok) {
          const transient =
            response.status === 408 || response.status === 429 || response.status >= 500;
          if (transient && attempt < this.options.maxRetries) {
            continue;
          }
          throw unavailable(
            transient
              ? "Local chat provider is temporarily unavailable"
              : "Local chat provider rejected the request"
          );
        }

        const payload = (await response.json()) as OllamaChatPayload;
        const content = payload.message?.content;
        if (typeof content !== "string" || !content.trim()) {
          throw invalidResponse();
        }

        const promptTokens = optionalFiniteNumber(payload.prompt_eval_count);
        const completionTokens = optionalFiniteNumber(payload.eval_count);
        const totalDurationNanoseconds = optionalFiniteNumber(payload.total_duration);
        return {
          content: content.trim(),
          provider: this.providerName,
          model: this.modelName,
          ...(promptTokens === undefined ? {} : { promptTokens }),
          ...(completionTokens === undefined ? {} : { completionTokens }),
          ...(totalDurationNanoseconds === undefined
            ? {}
            : { totalDurationMs: totalDurationNanoseconds / 1_000_000 })
        };
      } catch (error) {
        if (error instanceof AppError) {
          throw error;
        }
        if (request.signal?.aborted) {
          throw new AppError({
            code: "REQUEST_CANCELLED",
            message: "Request was cancelled",
            statusCode: 499,
            expose: false
          });
        }
        if (attempt < this.options.maxRetries) {
          continue;
        }
        throw unavailable(
          error instanceof DOMException && error.name === "AbortError"
            ? "Local chat provider request timed out"
            : "Local chat provider could not be reached"
        );
      } finally {
        clearTimeout(timeout);
      }
    }

    throw unavailable("Local chat provider is unavailable");
  }

  public async healthCheck(): Promise<ChatHealthResult> {
    try {
      const response = await this.fetchImplementation(`${this.options.baseUrl}/api/tags`, {
        signal: AbortSignal.timeout(this.options.timeoutMs)
      });
      if (!response.ok) {
        throw unavailable("Local chat provider is unavailable");
      }
      const payload: unknown = await response.json();
      if (
        typeof payload === "object" &&
        payload !== null &&
        Object.hasOwn(payload, "models") &&
        Array.isArray((payload as { models: unknown }).models)
      ) {
        const found = (payload as { models: Array<{ name?: unknown }> }).models.some(
          (model) =>
            typeof model.name === "string" &&
            (model.name === this.modelName || model.name.startsWith(`${this.modelName}:`))
        );
        if (!found) {
          return {
            status: "unavailable",
            provider: this.providerName,
            model: this.modelName,
            reason: "configured_model_not_available"
          };
        }
      }
      return { status: "ready", provider: this.providerName, model: this.modelName };
    } catch {
      return {
        status: "unavailable",
        provider: this.providerName,
        model: this.modelName,
        reason: "provider_unavailable"
      };
    }
  }
}
