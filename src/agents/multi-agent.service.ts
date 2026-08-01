import type { ChatProvider } from "../chat/chat.types.js";
import {
  ConversationRepositoryUnavailableError,
  type ConversationRepository
} from "../conversations/conversation.repository.js";
import type { StoredCitation } from "../conversations/conversation.types.js";
import { AppError } from "../errors/app-error.js";
import type { EvidenceRetriever } from "../rag/rag.service.js";
import {
  AgentRunRepositoryUnavailableError,
  type AgentRunRepository
} from "./agent-run.repository.js";
import type { MultiAgentResponse, MultiAgentRunOptions } from "./agent.types.js";
import {
  createInitialMultiAgentState,
  createMultiAgentGraph,
  type MultiAgentGraphState
} from "./multi-agent.graph.js";

const insufficientAnswer =
  "The available documents do not provide enough evidence to answer this question.";

function shortExcerpt(text: string): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  return normalized.length <= 240 ? normalized : `${normalized.slice(0, 237)}...`;
}

function titleFor(message: string): string {
  return message.replace(/\s+/g, " ").trim().slice(0, 120);
}

function citationsFromState(state: MultiAgentGraphState): StoredCitation[] {
  const draft = state.draft;
  if (!draft || draft.insufficientEvidence) {
    return [];
  }
  const uniqueIds = [...new Set(draft.citations.map((citation) => citation.evidenceId))];
  return uniqueIds.map((evidenceId) => {
    const index = Number(evidenceId.slice(1)) - 1;
    const record = state.evidence[index];
    if (!record) {
      throw new AppError({
        code: "UNSUPPORTED_CITATION",
        message: "The generated answer referenced unsupported evidence",
        statusCode: 502
      });
    }
    return {
      evidenceId,
      chunkId: record.chunkId,
      documentId: record.documentId,
      fileName: record.source.fileName,
      pageNumber: record.pageNumber,
      ...(record.lineStart === undefined ? {} : { lineStart: record.lineStart }),
      ...(record.lineEnd === undefined ? {} : { lineEnd: record.lineEnd }),
      excerpt: shortExcerpt(record.text),
      score: record.score
    };
  });
}

export interface MultiAgentServiceConfig {
  maxContextCharacters: number;
  maxHistoryMessages: number;
  temperature: number;
}

export class MultiAgentService {
  public constructor(
    private readonly retriever: EvidenceRetriever,
    private readonly chatProvider: ChatProvider,
    private readonly conversations: ConversationRepository,
    private readonly runs: AgentRunRepository,
    private readonly config: MultiAgentServiceConfig
  ) {}

  public async run(options: MultiAgentRunOptions): Promise<MultiAgentResponse> {
    const startedAt = new Date();
    let history: Array<{ role: "user" | "assistant"; content: string }> = [];
    try {
      if (options.conversationId) {
        const existing = await this.conversations.findById(
          options.tenantId,
          options.conversationId
        );
        if (!existing) {
          throw new AppError({
            code: "CONVERSATION_NOT_FOUND",
            message: "Conversation not found",
            statusCode: 404
          });
        }
        history = await this.conversations.recentMessages(
          options.tenantId,
          options.conversationId,
          this.config.maxHistoryMessages
        );
      }
    } catch (error) {
      if (error instanceof AppError) throw error;
      if (error instanceof ConversationRepositoryUnavailableError) {
        throw new AppError({
          code: "DATABASE_NOT_READY",
          message: "Conversation database is unavailable",
          statusCode: 503
        });
      }
      throw error;
    }

    const graph = createMultiAgentGraph({
      retriever: this.retriever,
      chatProvider: this.chatProvider,
      maxContextCharacters: this.config.maxContextCharacters,
      temperature: this.config.temperature,
      ...(options.signal ? { signal: options.signal } : {})
    });
    const state = await graph.invoke(
      createInitialMultiAgentState({
        tenantId: options.tenantId,
        question: options.message,
        documentIds: options.documentIds,
        topK: options.topK,
        history
      }),
      { recursionLimit: 12 }
    );

    const citations = citationsFromState(state);
    const insufficientEvidence = !state.draft || state.draft.insufficientEvidence;
    const answer = insufficientEvidence ? insufficientAnswer : state.draft?.answer ?? insufficientAnswer;
    const completedAt = new Date();
    const latencyMs = completedAt.getTime() - startedAt.getTime();

    let conversation;
    try {
      conversation = await this.conversations.saveExchange({
        tenantId: options.tenantId,
        ...(options.conversationId ? { conversationId: options.conversationId } : {}),
        title: titleFor(options.message),
        userContent: options.message,
        assistantContent: answer,
        citations,
        provider: this.chatProvider.providerName,
        model: this.chatProvider.modelName,
        retrievalCount: state.evidence.length,
        latencyMs,
        createdAt: completedAt
      });
    } catch (error) {
      if (error instanceof ConversationRepositoryUnavailableError) {
        throw new AppError({
          code: "DATABASE_NOT_READY",
          message: "Conversation database is unavailable",
          statusCode: 503
        });
      }
      throw error;
    }
    if (!conversation) {
      throw new AppError({
        code: "CONVERSATION_NOT_FOUND",
        message: "Conversation not found",
        statusCode: 404
      });
    }

    let run;
    try {
      run = await this.runs.save({
        tenantId: options.tenantId,
        conversationId: conversation.id,
        status: "completed",
        provider: this.chatProvider.providerName,
        model: this.chatProvider.modelName,
        retrievalAttempts: state.retrievalAttempts,
        traces: state.traces,
        createdAt: startedAt,
        completedAt
      });
    } catch (error) {
      if (error instanceof AgentRunRepositoryUnavailableError) {
        throw new AppError({
          code: "DATABASE_NOT_READY",
          message: "Agent run database is unavailable",
          statusCode: 503
        });
      }
      throw error;
    }

    return {
      runId: run.id,
      conversationId: conversation.id,
      answer,
      citations,
      insufficientEvidence,
      metadata: {
        provider: this.chatProvider.providerName,
        model: this.chatProvider.modelName,
        retrievalAttempts: state.retrievalAttempts,
        latencyMs,
        traces: state.traces
      }
    };
  }
}
