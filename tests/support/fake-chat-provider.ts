import { AppError } from "../../src/errors/app-error.js";
import type {
  ChatGenerationRequest,
  ChatGenerationResult,
  ChatHealthResult,
  ChatProvider
} from "../../src/chat/chat.types.js";

export class FakeChatProvider implements ChatProvider {
  public readonly providerName = "fake-chat";
  public readonly modelName = "deterministic-chat-model";
  public requests: ChatGenerationRequest[] = [];
  public response = JSON.stringify({
    answer: "The policy provides 24 working days of annual leave.",
    citations: [{ evidenceId: "E1" }],
    insufficientEvidence: false
  });
  public responses: string[] = [];
  public unavailable = false;

  public generate(request: ChatGenerationRequest): Promise<ChatGenerationResult> {
    this.requests.push(request);
    if (this.unavailable) {
      return Promise.reject(
        new AppError({
          code: "CHAT_PROVIDER_UNAVAILABLE",
          message: "Local chat provider is unavailable",
          statusCode: 503
        })
      );
    }
    return Promise.resolve({
      content: this.responses.shift() ?? this.response,
      provider: this.providerName,
      model: this.modelName,
      promptTokens: 10,
      completionTokens: 5
    });
  }

  public healthCheck(): Promise<ChatHealthResult> {
    return Promise.resolve({
      status: this.unavailable ? "unavailable" : "ready",
      provider: this.providerName,
      model: this.modelName
    });
  }
}
