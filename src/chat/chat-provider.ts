import { env } from "../config/env.js";
import type { ChatProvider } from "./chat.types.js";
import { OllamaChatProvider } from "./ollama-chat.provider.js";

export function createChatProvider(): ChatProvider {
  return new OllamaChatProvider({
    baseUrl: env.ollamaBaseUrl,
    model: env.ollamaChatModel,
    timeoutMs: env.ollamaChatTimeoutMs,
    maxRetries: env.ollamaChatMaxRetries
  });
}
