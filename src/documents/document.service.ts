import { AppError } from "../errors/app-error.js";
import { env } from "../config/env.js";
import { calculateSha256 } from "../ingestion/checksum.js";
import { chunkDocument } from "../ingestion/chunker.js";
import { DocumentParserRegistry } from "../ingestion/document-parser.js";
import { validateUploadedFile } from "../ingestion/file-validation.js";
import {
  DuplicateDocumentError,
  RepositoryUnavailableError,
  type DocumentRepository
} from "./document.repository.js";
import type {
  DocumentMetadata,
  DocumentStatus,
  PaginatedDocuments
} from "./document.types.js";
import { toDocumentMetadata } from "./document.types.js";

interface ListDocumentsOptions {
  page: number;
  limit: number;
  status?: DocumentStatus;
}

interface PaginatedDocumentMetadata {
  documents: DocumentMetadata[];
  pagination: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
  };
}

function duplicateError(existingDocumentId?: string): AppError {
  return new AppError({
    code: "DOCUMENT_ALREADY_EXISTS",
    message: "Document already exists for this tenant",
    statusCode: 409,
    ...(existingDocumentId
      ? { details: { existingDocumentId } }
      : {})
  });
}

function databaseNotReadyError(): AppError {
  return new AppError({
    code: "DATABASE_NOT_READY",
    message: "Document database is unavailable",
    statusCode: 503,
    expose: true
  });
}

function mapRepositoryError(error: unknown): never {
  if (error instanceof DuplicateDocumentError) {
    throw duplicateError(error.existingDocumentId);
  }

  if (error instanceof RepositoryUnavailableError) {
    throw databaseNotReadyError();
  }

  throw databaseNotReadyError();
}

export class DocumentService {
  public constructor(
    private readonly repository: DocumentRepository,
    private readonly parserRegistry = new DocumentParserRegistry()
  ) {}

  public async upload(tenantId: string, file: Express.Multer.File | undefined): Promise<DocumentMetadata> {
    if (!file) {
      throw new AppError({
        code: "FILE_REQUIRED",
        message: "Upload field 'file' is required",
        statusCode: 400
      });
    }

    const validatedFile = validateUploadedFile(file);
    const checksumSha256 = calculateSha256(file.buffer);

    let duplicate;
    try {
      duplicate = await this.repository.findByChecksum(tenantId, checksumSha256);
    } catch (error) {
      mapRepositoryError(error);
    }

    if (duplicate) {
      throw duplicateError(duplicate.id);
    }

    const now = new Date();
    let processingDocument;
    try {
      processingDocument = await this.repository.createProcessing({
        tenantId,
        originalName: validatedFile.originalName,
        mimeType: validatedFile.mimeType,
        sizeBytes: file.size,
        checksumSha256,
        createdAt: now
      });
    } catch (error) {
      mapRepositoryError(error);
    }

    try {
      const parsed = await this.parserRegistry.parse(validatedFile.mimeType, file.buffer);
      const chunks = chunkDocument(parsed, {
        size: env.chunkSizeChars,
        overlap: env.chunkOverlapChars
      });
      const completedAt = new Date();
      const chunkRecords = chunks.map((chunk) => ({
        tenantId,
        documentId: processingDocument.id,
        text: chunk.text,
        chunkIndex: chunk.chunkIndex,
        pageNumber: chunk.pageNumber,
        ...(chunk.lineStart === undefined ? {} : { lineStart: chunk.lineStart }),
        ...(chunk.lineEnd === undefined ? {} : { lineEnd: chunk.lineEnd }),
        characterStart: chunk.characterStart,
        characterEnd: chunk.characterEnd,
        source: {
          fileName: validatedFile.originalName,
          mimeType: validatedFile.mimeType
        },
        createdAt: completedAt
      }));

      const completed = await this.repository.completeIngestion(
        tenantId,
        processingDocument.id,
        {
          pageCount: parsed.pageCount,
          chunkCount: chunkRecords.length,
          extractedCharacterCount: parsed.extractedCharacterCount,
          updatedAt: completedAt
        },
        chunkRecords
      );

      return toDocumentMetadata(completed);
    } catch (error) {
      const failure =
        error instanceof AppError
          ? error
          : databaseNotReadyError();

      try {
        await this.repository.markFailed(
          tenantId,
          processingDocument.id,
          failure.code,
          failure.expose ? failure.message : "Document ingestion failed",
          new Date()
        );
      } catch {
        throw databaseNotReadyError();
      }

      throw failure;
    }
  }

  public async list(
    tenantId: string,
    options: ListDocumentsOptions
  ): Promise<PaginatedDocumentMetadata> {
    let result: PaginatedDocuments;
    try {
      result = await this.repository.list({
        tenantId,
        page: options.page,
        limit: options.limit,
        ...(options.status ? { status: options.status } : {})
      });
    } catch (error) {
      mapRepositoryError(error);
    }

    return {
      documents: result.documents.map(toDocumentMetadata),
      pagination: {
        page: options.page,
        limit: options.limit,
        totalItems: result.totalItems,
        totalPages: Math.ceil(result.totalItems / options.limit)
      }
    };
  }

  public async get(tenantId: string, documentId: string): Promise<DocumentMetadata> {
    let document;
    try {
      document = await this.repository.findById(tenantId, documentId);
    } catch (error) {
      mapRepositoryError(error);
    }

    if (!document) {
      throw new AppError({
        code: "DOCUMENT_NOT_FOUND",
        message: "Document not found",
        statusCode: 404
      });
    }

    return toDocumentMetadata(document);
  }

  public async delete(tenantId: string, documentId: string): Promise<void> {
    let deleted;
    try {
      deleted = await this.repository.delete(tenantId, documentId);
    } catch (error) {
      mapRepositoryError(error);
    }

    if (!deleted) {
      throw new AppError({
        code: "DOCUMENT_NOT_FOUND",
        message: "Document not found",
        statusCode: 404
      });
    }
  }
}
