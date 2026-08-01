import { ObjectId } from "mongodb";

import type { SemanticSearchRecord } from "../../src/embeddings/embedding.repository.js";
import type { EvidenceRetriever } from "../../src/rag/rag.service.js";
import type { RetrievalResponse, RetrievalSearchOptions } from "../../src/retrieval/retrieval.types.js";
import { MultiAgentService } from "../../src/agents/multi-agent.service.js";
import { FakeChatProvider } from "../support/fake-chat-provider.js";
import { InMemoryAgentRunRepository } from "../support/in-memory-agent-run.repository.js";
import { InMemoryConversationRepository } from "../support/in-memory-conversation.repository.js";

class AgentRetriever implements EvidenceRetriever {
  public calls: RetrievalSearchOptions[] = [];
  public results: SemanticSearchRecord[] = [
    {
      chunkId: new ObjectId().toHexString(),
      documentId: new ObjectId().toHexString(),
      text: "Annual leave is 24 working days.",
      score: 0.94,
      chunkIndex: 0,
      pageNumber: null,
      lineStart: 1,
      lineEnd: 1,
      source: { fileName: "policy.txt", mimeType: "text/plain" }
    }
  ];

  public search(options: RetrievalSearchOptions): Promise<RetrievalResponse> {
    this.calls.push(options);
    return Promise.resolve({
      query: options.query,
      provider: "fake",
      model: "fake-embedding",
      results: this.results
    });
  }
}

function json(value: unknown): string {
  return JSON.stringify(value);
}

function setup(responses: string[]) {
  const chat = new FakeChatProvider();
  chat.responses = [...responses];
  const retriever = new AgentRetriever();
  const conversations = new InMemoryConversationRepository();
  const runs = new InMemoryAgentRunRepository();
  const service = new MultiAgentService(retriever, chat, conversations, runs, {
    maxContextCharacters: 2_000,
    maxHistoryMessages: 4,
    temperature: 0.1
  });
  return { service, chat, retriever, conversations, runs };
}

const supervisor = json({ route: "retrieve", retrievalQuery: "annual leave allowance" });
const validWriter = json({
  answer: "Annual leave is 24 working days.",
  citations: [{ evidenceId: "E1" }],
  insufficientEvidence: false
});
const approved = json({ verdict: "approved", retryQuery: "", feedback: "grounded" });
const options = {
  tenantId: "tenant-a",
  message: "How much annual leave is provided?",
  documentIds: [] as string[],
  topK: 5
};

describe("four-agent LangGraph workflow", () => {
  it("runs supervisor, retrieval, writer, and reviewer in order", async () => {
    const { service, runs } = setup([supervisor, validWriter, approved]);
    const result = await service.run(options);
    expect(result.answer).toContain("24 working days");
    expect(result.metadata.retrievalAttempts).toBe(1);
    expect(result.metadata.traces.map((item) => item.node)).toEqual([
      "supervisor",
      "retrieval",
      "writer",
      "reviewer"
    ]);
    expect(runs.runs).toHaveLength(1);
    expect(JSON.stringify(runs.runs[0])).not.toContain("Annual leave is 24");
  });

  it("allows exactly one retrieval retry for an unsupported draft", async () => {
    const invalidWriter = json({
      answer: "Unsupported answer",
      citations: [{ evidenceId: "E99" }],
      insufficientEvidence: false
    });
    const { service, retriever } = setup([
      supervisor,
      invalidWriter,
      approved,
      validWriter,
      approved
    ]);
    const result = await service.run(options);
    expect(result.metadata.retrievalAttempts).toBe(2);
    expect(retriever.calls).toHaveLength(2);
    expect(result.metadata.traces.filter((item) => item.node === "reviewer")).toHaveLength(2);
    expect(result.insufficientEvidence).toBe(false);
  });

  it("terminates safely when the second review still requests retry", async () => {
    const retry = json({ verdict: "retry", retryQuery: "better query", feedback: "" });
    const { service, retriever } = setup([
      supervisor,
      validWriter,
      retry,
      validWriter,
      retry
    ]);
    const result = await service.run(options);
    expect(retriever.calls).toHaveLength(2);
    expect(result.metadata.retrievalAttempts).toBe(2);
    expect(result.insufficientEvidence).toBe(true);
    expect(result.citations).toEqual([]);
  });

  it("uses the one retry when a writer declines despite retrieved evidence", async () => {
    const insufficientWriter = json({
      answer: "The available documents are insufficient.",
      citations: [],
      insufficientEvidence: true
    });
    const insufficientReview = json({
      verdict: "insufficient",
      retryQuery: "",
      feedback: ""
    });
    const { service, retriever } = setup([
      supervisor,
      insufficientWriter,
      insufficientReview,
      validWriter,
      approved
    ]);
    const result = await service.run(options);
    expect(retriever.calls).toHaveLength(2);
    expect(result.metadata.retrievalAttempts).toBe(2);
    expect(result.insufficientEvidence).toBe(false);
  });

  it("terminates without retrieval when the supervisor reports insufficient scope", async () => {
    const { service, retriever, chat } = setup([
      json({ route: "insufficient", retrievalQuery: "not applicable" })
    ]);
    const result = await service.run(options);
    expect(retriever.calls).toHaveLength(0);
    expect(chat.requests).toHaveLength(1);
    expect(result.insufficientEvidence).toBe(true);
    expect(result.metadata.retrievalAttempts).toBe(0);
  });

  it("validates every agent's structured output", async () => {
    const { service } = setup([json({ route: "retrieve" })]);
    await expect(service.run(options)).rejects.toMatchObject({ code: "AGENT_OUTPUT_INVALID" });
  });

  it("keeps another tenant from continuing a conversation", async () => {
    const { service } = setup([
      supervisor,
      validWriter,
      approved,
      supervisor,
      validWriter,
      approved
    ]);
    const first = await service.run(options);
    await expect(
      service.run({ ...options, tenantId: "tenant-b", conversationId: first.conversationId })
    ).rejects.toMatchObject({ code: "CONVERSATION_NOT_FOUND" });
  });
});
