import { parseEnvironment } from "../src/config/env.js";

describe("Step 3 environment configuration", () => {
  it("defaults to local Ollama without an OpenAI key", () => {
    const parsed = parseEnvironment({});
    expect(parsed.embeddingProvider).toBe("ollama");
    expect(parsed.ollamaBaseUrl).toBe("http://localhost:11434");
    expect(parsed.ollamaEmbeddingModel).toBe("embeddinggemma");
  });

  it("rejects an invalid Ollama base URL", () => {
    expect(() => parseEnvironment({ OLLAMA_BASE_URL: "file:///tmp/model" })).toThrow(
      "OLLAMA_BASE_URL"
    );
  });

  it("rejects an invalid embedding batch size", () => {
    expect(() => parseEnvironment({ EMBEDDING_BATCH_SIZE: "0" })).toThrow(
      "EMBEDDING_BATCH_SIZE"
    );
  });

  it("rejects default top-k greater than maximum top-k", () => {
    expect(() =>
      parseEnvironment({ RETRIEVAL_TOP_K: "10", RETRIEVAL_MAX_TOP_K: "5" })
    ).toThrow("RETRIEVAL_TOP_K");
  });

  it("does not require an OpenAI API key", () => {
    expect(() => parseEnvironment({ EMBEDDING_PROVIDER: "ollama" })).not.toThrow();
  });

  it("defaults the chat baseline to local Ollama", () => {
    const parsed = parseEnvironment({});
    expect(parsed.chatProvider).toBe("ollama");
    expect(parsed.ollamaChatModel).toBe("qwen3:1.7b");
    expect(parsed.ragTemperature).toBe(0.1);
  });

  it("rejects invalid chat limits and temperature", () => {
    expect(() => parseEnvironment({ RAG_DEFAULT_TOP_K: "11", RAG_MAX_TOP_K: "10" })).toThrow(
      "RAG_DEFAULT_TOP_K"
    );
    expect(() => parseEnvironment({ RAG_TEMPERATURE: "2.1" })).toThrow("RAG_TEMPERATURE");
    expect(() => parseEnvironment({ OLLAMA_CHAT_TIMEOUT_MS: "0" })).toThrow(
      "OLLAMA_CHAT_TIMEOUT_MS"
    );
  });

  it("validates production authentication and CORS restrictions", () => {
    expect(() =>
      parseEnvironment({ NODE_ENV: "production", MONGODB_URI: "mongodb://localhost", AUTH_REQUIRED: "false" })
    ).toThrow("AUTH_REQUIRED");
    expect(() => parseEnvironment({ CORS_ALLOWED_ORIGINS: "*" })).toThrow(
      "CORS_ALLOWED_ORIGINS"
    );
    expect(() =>
      parseEnvironment({
        NODE_ENV: "production",
        MONGODB_URI: "mongodb://localhost",
        AUTH_REQUIRED: "true",
        CORS_ALLOWED_ORIGINS: "https://app.example.com"
      })
    ).not.toThrow();
  });
});
