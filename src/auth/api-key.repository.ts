export class ApiKeyRepositoryUnavailableError extends Error {
  public constructor() {
    super("API key repository is unavailable");
    this.name = "ApiKeyRepositoryUnavailableError";
  }
}

export interface CreateApiKeyRecord {
  tenantId: string;
  keyHash: string;
  label: string;
  createdAt: Date;
}

export interface ApiKeyRepository {
  isActive(tenantId: string, keyHash: string): Promise<boolean>;
  create(record: CreateApiKeyRecord): Promise<void>;
}
