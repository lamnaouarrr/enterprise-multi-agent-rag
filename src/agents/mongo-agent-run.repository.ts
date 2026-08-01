import type { Db, WithId } from "mongodb";

import { getMongoDatabase } from "../db/mongo.js";
import {
  AgentRunRepositoryUnavailableError,
  type AgentRunRepository
} from "./agent-run.repository.js";
import type { AgentRunRecord, SaveAgentRunInput } from "./agent.types.js";

export class MongoAgentRunRepository implements AgentRunRepository {
  private database(): Db {
    try {
      return getMongoDatabase();
    } catch {
      throw new AgentRunRepositoryUnavailableError();
    }
  }

  public async save(input: SaveAgentRunInput): Promise<AgentRunRecord> {
    const result = await this.database().collection<SaveAgentRunInput>("agent_runs").insertOne(input);
    const record: WithId<SaveAgentRunInput> = { _id: result.insertedId, ...input };
    return { id: record._id.toHexString(), ...input };
  }
}
