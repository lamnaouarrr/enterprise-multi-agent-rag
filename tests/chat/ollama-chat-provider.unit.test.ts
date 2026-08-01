import { OllamaChatProvider } from "../../src/chat/ollama-chat.provider.js";

function provider(fetchImplementation: typeof fetch, timeoutMs = 1_000, maxRetries = 1) {
  return new OllamaChatProvider({
    baseUrl: "http://localhost:11434",
    model: "qwen3:4b",
    timeoutMs,
    maxRetries,
    fetchImplementation
  });
}

const request = {
  systemPrompt: "System rules",
  userPrompt: "Evidence and question",
  history: [{ role: "user" as const, content: "Earlier question" }],
  temperature: 0.1
};

describe("Ollama chat provider", () => {
  it("forms a non-streaming structured chat request", async () => {
    const mockedFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          message: { content: '{"answer":"ok","citations":[],"insufficientEvidence":true}' },
          prompt_eval_count: 12,
          eval_count: 4,
          total_duration: 2_000_000
        }),
        { status: 200 }
      )
    );
    const result = await provider(mockedFetch).generate(request);
    const init = mockedFetch.mock.calls[0]?.[1];
    expect(typeof init?.body).toBe("string");
    const body = JSON.parse(init?.body as string) as {
      model: string;
      stream: boolean;
      think: boolean;
      messages: Array<{ role: string; content: string }>;
    };

    expect(body).toMatchObject({ model: "qwen3:4b", stream: false, think: false });
    expect(body.messages.map((message) => message.role)).toEqual([
      "system",
      "user",
      "user"
    ]);
    expect(result).toMatchObject({ promptTokens: 12, completionTokens: 4, totalDurationMs: 2 });
  });

  it("retries transient responses within the configured bound", async () => {
    const mockedFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: { content: "{}" } }), { status: 200 })
      );
    await expect(provider(mockedFetch).generate(request)).resolves.toMatchObject({ content: "{}" });
    expect(mockedFetch).toHaveBeenCalledTimes(2);
  });

  it("does not retry a permanent rejection", async () => {
    const mockedFetch = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 400 }));
    await expect(provider(mockedFetch).generate(request)).rejects.toMatchObject({
      code: "CHAT_PROVIDER_UNAVAILABLE"
    });
    expect(mockedFetch).toHaveBeenCalledTimes(1);
  });

  it("aborts a timed-out request", async () => {
    const mockedFetch = vi.fn<typeof fetch>().mockImplementation((_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      })
    );
    await expect(provider(mockedFetch, 5, 0).generate(request)).rejects.toMatchObject({
      code: "CHAT_PROVIDER_UNAVAILABLE",
      message: "Local chat provider request timed out"
    });
  });

  it("does not retry after caller cancellation", async () => {
    const controller = new AbortController();
    const mockedFetch = vi.fn<typeof fetch>().mockImplementation((_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(new DOMException("aborted", "AbortError"))
        );
      })
    );
    const pending = provider(mockedFetch, 1_000, 2).generate({ ...request, signal: controller.signal });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ code: "REQUEST_CANCELLED" });
    expect(mockedFetch).toHaveBeenCalledTimes(1);
  });

  it("rejects malformed successful responses", async () => {
    const mockedFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ message: {} }), { status: 200 })
    );
    await expect(provider(mockedFetch).generate(request)).rejects.toMatchObject({
      code: "CHAT_PROVIDER_RESPONSE_INVALID"
    });
  });

  it("reports model availability without generating output", async () => {
    const mockedFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ models: [{ name: "qwen3:4b" }] }), { status: 200 })
    );
    await expect(provider(mockedFetch).healthCheck()).resolves.toMatchObject({ status: "ready" });
    expect(mockedFetch).toHaveBeenCalledTimes(1);
  });
});
