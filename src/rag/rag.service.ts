import type { ChatProvider } from "../chat/chat.types.js";
import {
  ConversationRepositoryUnavailableError,
  type ConversationRepository
} from "../conversations/conversation.repository.js";
import type { StoredCitation } from "../conversations/conversation.types.js";
import { AppError } from "../errors/app-error.js";
import type { RetrievalResponse, RetrievalSearchOptions } from "../retrieval/retrieval.types.js";
import {
  buildEvidenceContext,
  buildUserPrompt,
  groundingSystemPrompt,
  toChatHistory
} from "./grounding-prompt.js";
import { modelRagOutputSchema } from "./rag.schemas.js";
import type { RagAskOptions, RagResponse } from "./rag.types.js";

export interface EvidenceRetriever {
  search(options: RetrievalSearchOptions): Promise<RetrievalResponse>;
}

export interface RagServiceOptions {
  maxContextCharacters: number;
  maxHistoryMessages: number;
  temperature: number;
}

const insufficientAnswer = "The available documents do not provide enough evidence to answer this question.";

function safeTitle(message: string): string {
  return message.replace(/\s+/g, " ").trim().slice(0, 120);
}

function excerpt(text: string): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  return normalized.length <= 240 ? normalized : `${normalized.slice(0, 237)}...`;
}

export class RagService {
  public constructor(
    private readonly retriever: EvidenceRetriever,
    private readonly chatProvider: ChatProvider,
    private readonly conversations: ConversationRepository,
    private readonly options: RagServiceOptions
  ) {}

  public async ask(options: RagAskOptions): Promise<RagResponse> {
    const startedAt = Date.now();
    let history: Array<{ role: "user" | "assistant"; content: string }> = [];

    try {
      if (options.conversationId) {
        const conversation = await this.conversations.findById(
          options.tenantId,
          options.conversationId
        );
        if (!conversation) {
          throw new AppError({
            code: "CONVERSATION_NOT_FOUND",
            message: "Conversation not found",
            statusCode: 404
          });
        }
        history = await this.conversations.recentMessages(
          options.tenantId,
          options.conversationId,
          this.options.maxHistoryMessages
        );
      }
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      if (error instanceof ConversationRepositoryUnavailableError) {
        throw new AppError({
          code: "DATABASE_NOT_READY",
          message: "Conversation database is unavailable",
          statusCode: 503
        });
      }
      throw error;
    }

    const retrieval = await this.retriever.search({
      tenantId: options.tenantId,
      query: options.message,
      topK: options.topK,
      documentIds: options.documentIds
    });
    const context = buildEvidenceContext(
      retrieval.results,
      this.options.maxContextCharacters
    );

    let answer = insufficientAnswer;
    let insufficientEvidence = true;
    let citations: StoredCitation[] = [];
    let promptTokens: number | undefined;
    let completionTokens: number | undefined;

    if (context.evidence.length > 0) {
      const generated = await this.chatProvider.generate({
        systemPrompt: groundingSystemPrompt,
        userPrompt: buildUserPrompt(options.message, context.text),
        history: toChatHistory(history),
        temperature: this.options.temperature,
        ...(options.signal ? { signal: options.signal } : {})
      });
      promptTokens = generated.promptTokens;
      completionTokens = generated.completionTokens;

      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(generated.content);
      } catch {
        throw new AppError({
          code: "CHAT_PROVIDER_RESPONSE_INVALID",
          message: "Local chat provider returned invalid structured output",
          statusCode: 502
        });
      }
      const parsed = modelRagOutputSchema.safeParse(parsedJson);
      if (!parsed.success) {
        throw new AppError({
          code: "CHAT_PROVIDER_RESPONSE_INVALID",
          message: "Local chat provider returned invalid structured output",
          statusCode: 502
        });
      }

      if (parsed.data.insufficientEvidence) {
        answer = parsed.data.answer.toLowerCase().includes("available documents")
          ? parsed.data.answer
          : insufficientAnswer;
      } else {
        const evidenceById = new Map(
          context.evidence.map((item) => [item.evidenceId, item.record])
        );
        const uniqueIds = [...new Set(parsed.data.citations.map((item) => item.evidenceId))];
        if (uniqueIds.length === 0 || uniqueIds.some((id) => !evidenceById.has(id))) {
          throw new AppError({
            code: "UNSUPPORTED_CITATION",
            message: "The generated answer referenced unsupported evidence",
            statusCode: 502
          });
        }
        answer = parsed.data.answer;
        insufficientEvidence = false;
        citations = uniqueIds.map((evidenceId) => {
          const record = evidenceById.get(evidenceId);
          if (!record) {
            throw new Error("Validated evidence was not found");
          }
          return {
            evidenceId,
            chunkId: record.chunkId,
            documentId: record.documentId,
            fileName: record.source.fileName,
            pageNumber: record.pageNumber,
            ...(record.lineStart === undefined ? {} : { lineStart: record.lineStart }),
            ...(record.lineEnd === undefined ? {} : { lineEnd: record.lineEnd }),
            excerpt: excerpt(record.text),
            score: record.score
          };
        });
      }
    }

    const latencyMs = Date.now() - startedAt;
    let conversation;
    try {
      conversation = await this.conversations.saveExchange({
        tenantId: options.tenantId,
        ...(options.conversationId ? { conversationId: options.conversationId } : {}),
        title: safeTitle(options.message),
        userContent: options.message,
        assistantContent: answer,
        citations,
        provider: this.chatProvider.providerName,
        model: this.chatProvider.modelName,
        retrievalCount: context.evidence.length,
        latencyMs,
        createdAt: new Date()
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

    return {
      conversationId: conversation.id,
      answer,
      citations,
      insufficientEvidence,
      metadata: {
        provider: this.chatProvider.providerName,
        model: this.chatProvider.modelName,
        retrievalCount: context.evidence.length,
        latencyMs,
        ...(promptTokens === undefined ? {} : { promptTokens }),
        ...(completionTokens === undefined ? {} : { completionTokens })
      }
    };
  }
}
