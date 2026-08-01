import { ObjectId } from "mongodb";

import type { ConversationRepository } from "../../src/conversations/conversation.repository.js";
import type {
  ConversationMessage,
  ConversationRecord,
  SaveExchangeInput
} from "../../src/conversations/conversation.types.js";

export class InMemoryConversationRepository implements ConversationRepository {
  public readonly conversations = new Map<string, ConversationRecord>();
  public readonly messages: ConversationMessage[] = [];
  public requestedHistoryLimit: number | undefined;

  public findById(tenantId: string, conversationId: string): Promise<ConversationRecord | null> {
    const conversation = this.conversations.get(conversationId);
    return Promise.resolve(conversation?.tenantId === tenantId ? conversation : null);
  }

  public recentMessages(
    tenantId: string,
    conversationId: string,
    limit: number
  ): Promise<ConversationMessage[]> {
    this.requestedHistoryLimit = limit;
    return Promise.resolve(
      this.messages
        .filter(
          (message) =>
            message.tenantId === tenantId && message.conversationId === conversationId
        )
        .slice(-limit)
    );
  }

  public saveExchange(input: SaveExchangeInput): Promise<ConversationRecord | null> {
    let conversation: ConversationRecord;
    if (input.conversationId) {
      const existing = this.conversations.get(input.conversationId);
      if (!existing || existing.tenantId !== input.tenantId) {
        return Promise.resolve(null);
      }
      conversation = { ...existing, updatedAt: input.createdAt };
    } else {
      conversation = {
        id: new ObjectId().toHexString(),
        tenantId: input.tenantId,
        title: input.title,
        createdAt: input.createdAt,
        updatedAt: input.createdAt
      };
    }
    this.conversations.set(conversation.id, conversation);
    this.messages.push(
      {
        id: new ObjectId().toHexString(),
        conversationId: conversation.id,
        tenantId: input.tenantId,
        role: "user",
        content: input.userContent,
        createdAt: input.createdAt
      },
      {
        id: new ObjectId().toHexString(),
        conversationId: conversation.id,
        tenantId: input.tenantId,
        role: "assistant",
        content: input.assistantContent,
        citations: input.citations,
        provider: input.provider,
        model: input.model,
        retrievalCount: input.retrievalCount,
        latencyMs: input.latencyMs,
        createdAt: new Date(input.createdAt.getTime() + 1)
      }
    );
    return Promise.resolve(conversation);
  }
}
