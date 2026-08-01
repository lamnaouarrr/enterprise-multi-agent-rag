import type {
  ApiKeyRepository,
  CreateApiKeyRecord
} from "../../src/auth/api-key.repository.js";

export class InMemoryApiKeyRepository implements ApiKeyRepository {
  public readonly records: CreateApiKeyRecord[] = [];

  public isActive(tenantId: string, keyHash: string): Promise<boolean> {
    return Promise.resolve(
      this.records.some((record) => record.tenantId === tenantId && record.keyHash === keyHash)
    );
  }

  public create(record: CreateApiKeyRecord): Promise<void> {
    this.records.push(record);
    return Promise.resolve();
  }
}
