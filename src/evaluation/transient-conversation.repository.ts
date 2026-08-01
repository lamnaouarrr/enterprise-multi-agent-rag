import { ObjectId } from "mongodb";

import type { ConversationRepository } from "../conversations/conversation.repository.js";
import type {
  ConversationMessage,
  ConversationRecord,
  SaveExchangeInput
} from "../conversations/conversation.types.js";

export class TransientConversationRepository implements ConversationRepository {
  public findById(): Promise<ConversationRecord | null> {
    return Promise.resolve(null);
  }

  public recentMessages(): Promise<ConversationMessage[]> {
    return Promise.resolve([]);
  }

  public saveExchange(input: SaveExchangeInput): Promise<ConversationRecord> {
    return Promise.resolve({
      id: new ObjectId().toHexString(),
      tenantId: input.tenantId,
      title: input.title,
      createdAt: input.createdAt,
      updatedAt: input.createdAt
    });
  }
}
