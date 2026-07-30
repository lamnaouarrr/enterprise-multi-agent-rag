import { ObjectId } from "mongodb";

import {
  DuplicateDocumentError,
  type DocumentRepository
} from "../../src/documents/document.repository.js";
import type {
  ChunkRecordInput,
  CompleteDocumentInput,
  CreateDocumentInput,
  DocumentRecord,
  ListDocumentsQuery,
  PaginatedDocuments
} from "../../src/documents/document.types.js";

export class InMemoryDocumentRepository implements DocumentRepository {
  public readonly documents = new Map<string, DocumentRecord>();
  public readonly chunks: ChunkRecordInput[] = [];

  public findByChecksum(
    tenantId: string,
    checksumSha256: string
  ): Promise<DocumentRecord | null> {
    return Promise.resolve(
      [...this.documents.values()].find(
        (document) =>
          document.tenantId === tenantId && document.checksumSha256 === checksumSha256
      ) ?? null
    );
  }

  public async createProcessing(input: CreateDocumentInput): Promise<DocumentRecord> {
    const duplicate = await this.findByChecksum(input.tenantId, input.checksumSha256);
    if (duplicate) {
      throw new DuplicateDocumentError(duplicate.id);
    }

    const document: DocumentRecord = {
      id: new ObjectId().toHexString(),
      ...input,
      status: "processing",
      pageCount: 0,
      chunkCount: 0,
      extractedCharacterCount: 0,
      updatedAt: input.createdAt
    };
    this.documents.set(document.id, document);
    return document;
  }

  public completeIngestion(
    tenantId: string,
    documentId: string,
    completion: CompleteDocumentInput,
    chunks: ChunkRecordInput[]
  ): Promise<DocumentRecord> {
    const document = this.documents.get(documentId);
    if (!document || document.tenantId !== tenantId) {
      throw new Error("Processing document not found");
    }

    const completed: DocumentRecord = {
      ...document,
      ...completion,
      status: "ready"
    };
    this.chunks.push(...chunks);
    this.documents.set(documentId, completed);
    return Promise.resolve(completed);
  }

  public markFailed(
    tenantId: string,
    documentId: string,
    failureCode: string,
    failureMessage: string,
    updatedAt: Date
  ): Promise<void> {
    const document = this.documents.get(documentId);
    if (!document || document.tenantId !== tenantId) {
      return Promise.resolve();
    }

    for (let index = this.chunks.length - 1; index >= 0; index -= 1) {
      const chunk = this.chunks[index];
      if (chunk?.tenantId === tenantId && chunk.documentId === documentId) {
        this.chunks.splice(index, 1);
      }
    }

    this.documents.set(documentId, {
      ...document,
      status: "failed",
      failureCode,
      failureMessage,
      chunkCount: 0,
      updatedAt
    });
    return Promise.resolve();
  }

  public list(query: ListDocumentsQuery): Promise<PaginatedDocuments> {
    const matching = [...this.documents.values()]
      .filter(
        (document) =>
          document.tenantId === query.tenantId &&
          (query.status === undefined || document.status === query.status)
      )
      .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime());
    const start = (query.page - 1) * query.limit;

    return Promise.resolve({
      documents: matching.slice(start, start + query.limit),
      totalItems: matching.length
    });
  }

  public findById(tenantId: string, documentId: string): Promise<DocumentRecord | null> {
    const document = this.documents.get(documentId);
    return Promise.resolve(document?.tenantId === tenantId ? document : null);
  }

  public delete(tenantId: string, documentId: string): Promise<boolean> {
    const document = this.documents.get(documentId);
    if (!document || document.tenantId !== tenantId) {
      return Promise.resolve(false);
    }

    for (let index = this.chunks.length - 1; index >= 0; index -= 1) {
      const chunk = this.chunks[index];
      if (chunk?.tenantId === tenantId && chunk.documentId === documentId) {
        this.chunks.splice(index, 1);
      }
    }

    this.documents.delete(documentId);
    return Promise.resolve(true);
  }
}
