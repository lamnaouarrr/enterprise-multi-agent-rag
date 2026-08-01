import type {
  ConversationMessage,
  ConversationRecord,
  SaveExchangeInput
} from "./conversation.types.js";

export class ConversationRepositoryUnavailableError extends Error {
  public constructor() {
    super("Conversation repository is unavailable");
    this.name = "ConversationRepositoryUnavailableError";
  }
}

export interface ConversationRepository {
  findById(tenantId: string, conversationId: string): Promise<ConversationRecord | null>;
  recentMessages(
    tenantId: string,
    conversationId: string,
    limit: number
  ): Promise<ConversationMessage[]>;
  saveExchange(input: SaveExchangeInput): Promise<ConversationRecord | null>;
}
