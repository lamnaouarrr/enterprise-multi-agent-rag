import type { Db } from "mongodb";

import { getMongoDatabase } from "../db/mongo.js";
import {
  ApiKeyRepositoryUnavailableError,
  type ApiKeyRepository,
  type CreateApiKeyRecord
} from "./api-key.repository.js";

interface MongoApiKey extends CreateApiKeyRecord {
  active: boolean;
}

export class MongoApiKeyRepository implements ApiKeyRepository {
  private database(): Db {
    try {
      return getMongoDatabase();
    } catch {
      throw new ApiKeyRepositoryUnavailableError();
    }
  }

  public async isActive(tenantId: string, keyHash: string): Promise<boolean> {
    const record = await this.database().collection<MongoApiKey>("tenant_api_keys").findOne(
      { tenantId, keyHash, active: true },
      { projection: { _id: 1 } }
    );
    return Boolean(record);
  }

  public async create(record: CreateApiKeyRecord): Promise<void> {
    await this.database().collection<MongoApiKey>("tenant_api_keys").insertOne({
      ...record,
      active: true
    });
  }
}
