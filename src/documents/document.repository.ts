import type {
  ChunkRecordInput,
  CompleteDocumentInput,
  CreateDocumentInput,
  DocumentRecord,
  ListDocumentsQuery,
  PaginatedDocuments
} from "./document.types.js";

export class RepositoryUnavailableError extends Error {
  public constructor() {
    super("Document repository is unavailable");
    this.name = "RepositoryUnavailableError";
  }
}

export class DuplicateDocumentError extends Error {
  public constructor(public readonly existingDocumentId?: string) {
    super("Document already exists");
    this.name = "DuplicateDocumentError";
  }
}

export interface DocumentRepository {
  findByChecksum(tenantId: string, checksumSha256: string): Promise<DocumentRecord | null>;
  createProcessing(input: CreateDocumentInput): Promise<DocumentRecord>;
  completeIngestion(
    tenantId: string,
    documentId: string,
    completion: CompleteDocumentInput,
    chunks: ChunkRecordInput[]
  ): Promise<DocumentRecord>;
  markFailed(
    tenantId: string,
    documentId: string,
    failureCode: string,
    failureMessage: string,
    updatedAt: Date
  ): Promise<void>;
  list(query: ListDocumentsQuery): Promise<PaginatedDocuments>;
  findById(tenantId: string, documentId: string): Promise<DocumentRecord | null>;
  delete(tenantId: string, documentId: string): Promise<boolean>;
}
