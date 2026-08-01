import { ObjectId, type Db, type WithId } from "mongodb";

import { getMongoDatabase } from "../db/mongo.js";
import {
  ConversationRepositoryUnavailableError,
  type ConversationRepository
} from "./conversation.repository.js";
import type {
  ConversationMessage,
  ConversationRecord,
  SaveExchangeInput,
  StoredCitation
} from "./conversation.types.js";

interface MongoConversation {
  tenantId: string;
  title: string;
  createdAt: Date;
  updatedAt: Date;
}

interface MongoMessage {
  conversationId: ObjectId;
  tenantId: string;
  role: "user" | "assistant";
  content: string;
  citations?: StoredCitation[];
  provider?: string;
  model?: string;
  retrievalCount?: number;
  latencyMs?: number;
  createdAt: Date;
}

function toConversation(record: WithId<MongoConversation>): ConversationRecord {
  return { id: record._id.toHexString(), ...record };
}

function toMessage(record: WithId<MongoMessage>): ConversationMessage {
  return {
    id: record._id.toHexString(),
    conversationId: record.conversationId.toHexString(),
    tenantId: record.tenantId,
    role: record.role,
    content: record.content,
    ...(record.citations ? { citations: record.citations } : {}),
    ...(record.provider ? { provider: record.provider } : {}),
    ...(record.model ? { model: record.model } : {}),
    ...(record.retrievalCount === undefined
      ? {}
      : { retrievalCount: record.retrievalCount }),
    ...(record.latencyMs === undefined ? {} : { latencyMs: record.latencyMs }),
    createdAt: record.createdAt
  };
}

export class MongoConversationRepository implements ConversationRepository {
  private database(): Db {
    try {
      return getMongoDatabase();
    } catch {
      throw new ConversationRepositoryUnavailableError();
    }
  }

  public async findById(
    tenantId: string,
    conversationId: string
  ): Promise<ConversationRecord | null> {
    const record = await this.database()
      .collection<MongoConversation>("conversations")
      .findOne({ _id: new ObjectId(conversationId), tenantId });
    return record ? toConversation(record) : null;
  }

  public async recentMessages(
    tenantId: string,
    conversationId: string,
    limit: number
  ): Promise<ConversationMessage[]> {
    if (limit === 0) {
      return [];
    }
    const records = await this.database()
      .collection<MongoMessage>("messages")
      .find({ tenantId, conversationId: new ObjectId(conversationId) })
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit)
      .toArray();
    return records.reverse().map(toMessage);
  }

  public async saveExchange(input: SaveExchangeInput): Promise<ConversationRecord | null> {
    const database = this.database();
    const session = database.client.startSession();
    const conversationId = input.conversationId
      ? new ObjectId(input.conversationId)
      : new ObjectId();
    let conversation: WithId<MongoConversation> | null = null;

    try {
      await session.withTransaction(async () => {
        const conversations = database.collection<MongoConversation>("conversations");
        if (input.conversationId) {
          conversation = await conversations.findOneAndUpdate(
            { _id: conversationId, tenantId: input.tenantId },
            { $set: { updatedAt: input.createdAt } },
            { session, returnDocument: "after" }
          );
          if (!conversation) {
            return;
          }
        } else {
          const created: MongoConversation = {
            tenantId: input.tenantId,
            title: input.title,
            createdAt: input.createdAt,
            updatedAt: input.createdAt
          };
          await conversations.insertOne({ _id: conversationId, ...created }, { session });
          conversation = { _id: conversationId, ...created };
        }

        const messages = database.collection<MongoMessage>("messages");
        await messages.insertMany(
          [
            {
              conversationId,
              tenantId: input.tenantId,
              role: "user",
              content: input.userContent,
              createdAt: input.createdAt
            },
            {
              conversationId,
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
          ],
          { session, ordered: true }
        );
      });
    } finally {
      await session.endSession();
    }

    return conversation ? toConversation(conversation) : null;
  }
}
