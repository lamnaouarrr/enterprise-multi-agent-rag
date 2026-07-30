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
});
