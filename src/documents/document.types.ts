import type { SupportedMimeType } from "../ingestion/file-validation.js";

export type DocumentStatus = "processing" | "ready" | "failed";

export interface DocumentRecord {
  id: string;
  tenantId: string;
  originalName: string;
  mimeType: SupportedMimeType;
  sizeBytes: number;
  checksumSha256: string;
  status: DocumentStatus;
  pageCount: number;
  chunkCount: number;
  extractedCharacterCount: number;
  failureCode?: string;
  failureMessage?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ChunkRecordInput {
  tenantId: string;
  documentId: string;
  text: string;
  chunkIndex: number;
  pageNumber: number | null;
  lineStart?: number;
  lineEnd?: number;
  characterStart?: number;
  characterEnd?: number;
  source: {
    fileName: string;
    mimeType: SupportedMimeType;
  };
  createdAt: Date;
  embedding?: number[];
  embeddingProvider?: string;
  embeddingModel?: string;
  embeddingDimensions?: number;
  embeddingVersion?: number;
  embeddedAt?: Date;
}

export interface CreateDocumentInput {
  tenantId: string;
  originalName: string;
  mimeType: SupportedMimeType;
  sizeBytes: number;
  checksumSha256: string;
  createdAt: Date;
}

export interface CompleteDocumentInput {
  pageCount: number;
  chunkCount: number;
  extractedCharacterCount: number;
  updatedAt: Date;
}

export interface ListDocumentsQuery {
  tenantId: string;
  page: number;
  limit: number;
  status?: DocumentStatus;
}

export interface PaginatedDocuments {
  documents: DocumentRecord[];
  totalItems: number;
}

export interface DocumentMetadata {
  id: string;
  tenantId: string;
  originalName: string;
  mimeType: SupportedMimeType;
  sizeBytes: number;
  checksumSha256: string;
  status: DocumentStatus;
  pageCount: number;
  chunkCount: number;
  extractedCharacterCount: number;
  failureCode?: string;
  failureMessage?: string;
  createdAt: string;
  updatedAt: string;
}

export function toDocumentMetadata(record: DocumentRecord): DocumentMetadata {
  return {
    id: record.id,
    tenantId: record.tenantId,
    originalName: record.originalName,
    mimeType: record.mimeType,
    sizeBytes: record.sizeBytes,
    checksumSha256: record.checksumSha256,
    status: record.status,
    pageCount: record.pageCount,
    chunkCount: record.chunkCount,
    extractedCharacterCount: record.extractedCharacterCount,
    ...(record.failureCode ? { failureCode: record.failureCode } : {}),
    ...(record.failureMessage ? { failureMessage: record.failureMessage } : {}),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString()
  };
}
