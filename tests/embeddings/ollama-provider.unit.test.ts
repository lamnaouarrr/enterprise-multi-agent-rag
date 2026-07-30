import { logger } from "../../src/config/logger.js";
import { OllamaEmbeddingProvider } from "../../src/embeddings/ollama-embedding.provider.js";

function provider(fetchImplementation: typeof fetch, maxRetries = 0, timeoutMs = 1_000) {
  return new OllamaEmbeddingProvider({
    baseUrl: "http://localhost:11434",
    model: "embeddinggemma",
    timeoutMs,
    maxRetries,
    fetchImplementation
  });
}

describe("Ollama embedding provider", () => {
  it("sends document batches and returns validated metadata", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ embeddings: [[1, 2], [3, 4]] }), { status: 200 })
    );
    const result = await provider(fetchMock).embedDocuments(["first", "second"]);
    const request = fetchMock.mock.calls[0];
    const rawBody = request?.[1]?.body;
    expect(typeof rawBody).toBe("string");
    const body = JSON.parse(typeof rawBody === "string" ? rawBody : "") as {
      model: string;
      input: string[];
    };

    expect(request?.[0]).toBe("http://localhost:11434/api/embed");
    expect(body).toEqual({ model: "embeddinggemma", input: ["first", "second"] });
    expect(result).toMatchObject({ dimensions: 2, provider: "ollama", model: "embeddinggemma" });
  });

  it("embeds a query", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ embeddings: [[1, 2, 3]] }), { status: 200 })
    );
    await expect(provider(fetchMock).embedQuery("query")).resolves.toEqual([1, 2, 3]);
  });

  it("rejects empty input before making a request", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    await expect(provider(fetchMock).embedDocuments([])).rejects.toMatchObject({
      code: "INVALID_EMBEDDING_INPUT"
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    { name: "non-finite", embeddings: [[1, Number.NaN]] },
    { name: "empty", embeddings: [[]] },
    { name: "inconsistent", embeddings: [[1, 2], [1]] }
  ])("rejects $name vectors", async ({ embeddings }) => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ embeddings }), { status: 200 })
    );
    const texts = embeddings.length === 2 ? ["one", "two"] : ["one"];
    await expect(provider(fetchMock).embedDocuments(texts)).rejects.toMatchObject({
      code: "INVALID_EMBEDDING_RESPONSE"
    });
  });

  it("rejects malformed responses", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ vectors: [[1]] }), { status: 200 })
    );
    await expect(provider(fetchMock).embedQuery("query")).rejects.toMatchObject({
      code: "EMBEDDING_PROVIDER_UNAVAILABLE"
    });
  });

  it("retries transient failures within the configured bound", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("busy", { status: 503 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ embeddings: [[1, 2]] }), { status: 200 })
      );
    await expect(provider(fetchMock, 1).embedQuery("query")).resolves.toEqual([1, 2]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not retry permanent failures", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response("bad request", { status: 400 })
    );
    await expect(provider(fetchMock, 2).embedQuery("query")).rejects.toMatchObject({
      code: "EMBEDDING_PROVIDER_UNAVAILABLE"
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("aborts timed-out requests", async () => {
    const fetchMock = vi.fn<typeof fetch>((_input, init) => {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("aborted", "AbortError"));
        });
      });
    });
    await expect(provider(fetchMock, 0, 5).embedQuery("query")).rejects.toMatchObject({
      code: "EMBEDDING_PROVIDER_UNAVAILABLE"
    });
  });

  it("does not log complete vectors or input text", async () => {
    const marker = "PRIVATE-CHUNK-MARKER";
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ embeddings: [[12345, 67890]] }), { status: 200 })
    );
    const infoSpy = vi.spyOn(logger, "info");
    const errorSpy = vi.spyOn(logger, "error");
    await provider(fetchMock).embedQuery(marker);
    const directStrings = [...infoSpy.mock.calls, ...errorSpy.mock.calls]
      .flat()
      .filter((value): value is string => typeof value === "string")
      .join(" ");
    expect(directStrings).not.toContain(marker);
    expect(directStrings).not.toContain("12345");
  });
});
