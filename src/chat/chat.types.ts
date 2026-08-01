export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ChatGenerationRequest {
  systemPrompt: string;
  userPrompt: string;
  history: ChatMessage[];
  temperature: number;
  jsonSchema?: Readonly<Record<string, unknown>>;
  signal?: AbortSignal;
}

export interface ChatGenerationResult {
  content: string;
  provider: string;
  model: string;
  promptTokens?: number;
  completionTokens?: number;
  totalDurationMs?: number;
}

export interface ChatHealthResult {
  status: "ready" | "unavailable";
  provider: string;
  model: string;
  reason?: string;
}

export interface ChatProvider {
  readonly providerName: string;
  readonly modelName: string;
  generate(request: ChatGenerationRequest): Promise<ChatGenerationResult>;
  healthCheck(): Promise<ChatHealthResult>;
}
