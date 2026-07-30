import {
  MongoServerError,
  ObjectId,
  type Collection,
  type Db,
  type Filter,
  type WithId
} from "mongodb";

import { getMongoDatabase } from "../db/mongo.js";
import {
  VectorIndexUnavailableError,
  type ChunkEmbeddingUpdate,
  type EmbeddingChunk,
  type EmbeddingChunkScope,
  type EmbeddingCompatibility,
  type EmbeddingRepository,
  type FindEmbeddingChunksOptions,
  type SemanticSearchOptions,
  type SemanticSearchRecord
} from "../embeddings/embedding.repository.js";
import type { SupportedMimeType } from "../ingestion/file-validation.js";
import {
  DuplicateDocumentError,
  RepositoryUnavailableError,
  type DocumentRepository
} from "./document.repository.js";
import type {
  ChunkRecordInput,
  CompleteDocumentInput,
  CreateDocumentInput,
  DocumentRecord,
  DocumentStatus,
  ListDocumentsQuery,
  PaginatedDocuments
} from "./document.types.js";

interface MongoDocument {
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

interface MongoChunk {
  tenantId: string;
  documentId: ObjectId;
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

function toDocumentRecord(record: WithId<MongoDocument>): DocumentRecord {
  return {
    id: record._id.toHexString(),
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
    createdAt: record.createdAt,
    updatedAt: record.updatedAt
  };
}

function chunkScopeFilter(scope: EmbeddingChunkScope): Filter<MongoChunk> {
  return {
    tenantId: scope.tenantId,
    ...(scope.documentId ? { documentId: new ObjectId(scope.documentId) } : {})
  };
}

function incompatibleEmbeddingFilter(
  compatibility: EmbeddingCompatibility
): Filter<MongoChunk> {
  return {
    $or: [
      { embedding: { $exists: false } },
      { embeddingProvider: { $ne: compatibility.provider } },
      { embeddingModel: { $ne: compatibility.model } },
      { embeddingVersion: { $ne: compatibility.version } },
      ...(compatibility.dimensions
        ? [{ embeddingDimensions: { $ne: compatibility.dimensions } }]
        : [])
    ]
  };
}

function toEmbeddingChunk(record: WithId<MongoChunk>): EmbeddingChunk {
  return {
    id: record._id.toHexString(),
    tenantId: record.tenantId,
    documentId: record.documentId.toHexString(),
    text: record.text,
    ...(record.embedding ? { embedding: record.embedding } : {}),
    ...(record.embeddingProvider ? { embeddingProvider: record.embeddingProvider } : {}),
    ...(record.embeddingModel ? { embeddingModel: record.embeddingModel } : {}),
    ...(record.embeddingDimensions
      ? { embeddingDimensions: record.embeddingDimensions }
      : {}),
    ...(record.embeddingVersion ? { embeddingVersion: record.embeddingVersion } : {})
  };
}

export class MongoDocumentRepository implements DocumentRepository, EmbeddingRepository {
  private database(): Db {
    try {
      return getMongoDatabase();
    } catch {
      throw new RepositoryUnavailableError();
    }
  }

  private documents(database: Db): Collection<MongoDocument> {
    return database.collection<MongoDocument>("documents");
  }

  private chunks(database: Db): Collection<MongoChunk> {
    return database.collection<MongoChunk>("chunks");
  }

  public async findByChecksum(
    tenantId: string,
    checksumSha256: string
  ): Promise<DocumentRecord | null> {
    const record = await this.documents(this.database()).findOne({ tenantId, checksumSha256 });
    return record ? toDocumentRecord(record) : null;
  }

  public async createProcessing(input: CreateDocumentInput): Promise<DocumentRecord> {
    const database = this.database();
    const documents = this.documents(database);
    const record: MongoDocument = {
      ...input,
      status: "processing",
      pageCount: 0,
      chunkCount: 0,
      extractedCharacterCount: 0,
      updatedAt: input.createdAt
    };

    try {
      const result = await documents.insertOne(record);
      return toDocumentRecord({ ...record, _id: result.insertedId });
    } catch (error) {
      if (error instanceof MongoServerError && error.code === 11000) {
        const existing = await documents.findOne({
          tenantId: input.tenantId,
          checksumSha256: input.checksumSha256
        });
        throw new DuplicateDocumentError(existing?._id.toHexString());
      }

      throw error;
    }
  }

  public async completeIngestion(
    tenantId: string,
    documentId: string,
    completion: CompleteDocumentInput,
    chunks: ChunkRecordInput[]
  ): Promise<DocumentRecord> {
    const database = this.database();
    const client = database.client;
    const session = client.startSession();
    const objectId = new ObjectId(documentId);
    let completed: WithId<MongoDocument> | null = null;

    try {
      await session.withTransaction(async () => {
        const mongoChunks: MongoChunk[] = chunks.map((chunk) => ({
          tenantId: chunk.tenantId,
          documentId: new ObjectId(chunk.documentId),
          text: chunk.text,
          chunkIndex: chunk.chunkIndex,
          pageNumber: chunk.pageNumber,
          ...(chunk.lineStart === undefined ? {} : { lineStart: chunk.lineStart }),
          ...(chunk.lineEnd === undefined ? {} : { lineEnd: chunk.lineEnd }),
          ...(chunk.characterStart === undefined
            ? {}
            : { characterStart: chunk.characterStart }),
          ...(chunk.characterEnd === undefined ? {} : { characterEnd: chunk.characterEnd }),
          source: chunk.source,
          createdAt: chunk.createdAt
        }));

        await this.chunks(database).insertMany(mongoChunks, { session, ordered: true });
        completed = await this.documents(database).findOneAndUpdate(
          { _id: objectId, tenantId, status: "processing" },
          {
            $set: {
              ...completion,
              status: "ready"
            },
            $unset: {
              failureCode: "",
              failureMessage: ""
            }
          },
          { session, returnDocument: "after" }
        );

        if (!completed) {
          throw new Error("Processing document was not found");
        }
      });
    } finally {
      await session.endSession();
    }

    if (!completed) {
      throw new Error("Document ingestion transaction did not complete");
    }

    return toDocumentRecord(completed);
  }

  public async markFailed(
    tenantId: string,
    documentId: string,
    failureCode: string,
    failureMessage: string,
    updatedAt: Date
  ): Promise<void> {
    const database = this.database();
    const objectId = new ObjectId(documentId);

    await this.chunks(database).deleteMany({ tenantId, documentId: objectId });
    await this.documents(database).updateOne(
      { _id: objectId, tenantId },
      {
        $set: {
          status: "failed",
          failureCode,
          failureMessage,
          chunkCount: 0,
          updatedAt
        }
      }
    );
  }

  public async list(query: ListDocumentsQuery): Promise<PaginatedDocuments> {
    const documents = this.documents(this.database());
    const filter: Filter<MongoDocument> = {
      tenantId: query.tenantId,
      ...(query.status ? { status: query.status } : {})
    };
    const [records, totalItems] = await Promise.all([
      documents
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((query.page - 1) * query.limit)
        .limit(query.limit)
        .toArray(),
      documents.countDocuments(filter)
    ]);

    return {
      documents: records.map(toDocumentRecord),
      totalItems
    };
  }

  public async findById(tenantId: string, documentId: string): Promise<DocumentRecord | null> {
    const record = await this.documents(this.database()).findOne({
      _id: new ObjectId(documentId),
      tenantId
    });
    return record ? toDocumentRecord(record) : null;
  }

  public async delete(tenantId: string, documentId: string): Promise<boolean> {
    const database = this.database();
    const session = database.client.startSession();
    const objectId = new ObjectId(documentId);
    let deleted = false;

    try {
      await session.withTransaction(async () => {
        const existing = await this.documents(database).findOne(
          { _id: objectId, tenantId },
          { session, projection: { _id: 1 } }
        );

        if (!existing) {
          return;
        }

        await this.chunks(database).deleteMany({ tenantId, documentId: objectId }, { session });
        const result = await this.documents(database).deleteOne(
          { _id: objectId, tenantId },
          { session }
        );

        if (result.deletedCount !== 1) {
          throw new Error("Document deletion did not complete");
        }

        deleted = true;
      });
    } finally {
      await session.endSession();
    }

    return deleted;
  }

  public countChunks(scope: EmbeddingChunkScope): Promise<number> {
    return this.chunks(this.database()).countDocuments(chunkScopeFilter(scope));
  }

  public countChunksRequiringEmbedding(
    scope: EmbeddingChunkScope,
    compatibility: EmbeddingCompatibility,
    force: boolean
  ): Promise<number> {
    return this.chunks(this.database()).countDocuments({
      ...chunkScopeFilter(scope),
      ...(force ? {} : incompatibleEmbeddingFilter(compatibility))
    });
  }

  public async findChunksRequiringEmbedding(
    options: FindEmbeddingChunksOptions
  ): Promise<EmbeddingChunk[]> {
    const records = await this.chunks(this.database())
      .find({
        ...chunkScopeFilter(options),
        ...(options.force ? {} : incompatibleEmbeddingFilter(options.compatibility)),
        ...(options.afterId ? { _id: { $gt: new ObjectId(options.afterId) } } : {})
      })
      .sort({ _id: 1 })
      .limit(options.limit)
      .toArray();
    return records.map(toEmbeddingChunk);
  }

  public async updateChunkEmbeddings(
    tenantId: string,
    updates: ChunkEmbeddingUpdate[]
  ): Promise<number> {
    if (updates.length === 0) {
      return 0;
    }
    const result = await this.chunks(this.database()).bulkWrite(
      updates.map((update) => ({
        updateOne: {
          filter: {
            _id: new ObjectId(update.chunkId),
            documentId: new ObjectId(update.documentId),
            tenantId
          },
          update: {
            $set: {
              embedding: update.embedding,
              embeddingProvider: update.provider,
              embeddingModel: update.model,
              embeddingDimensions: update.dimensions,
              embeddingVersion: update.version,
              embeddedAt: update.embeddedAt
            }
          }
        }
      })),
      { ordered: true }
    );
    return result.modifiedCount;
  }

  public async semanticSearch(options: SemanticSearchOptions): Promise<SemanticSearchRecord[]> {
    try {
      const filter = {
        tenantId: options.tenantId,
        ...(options.documentIds?.length
          ? { documentId: { $in: options.documentIds.map((id) => new ObjectId(id)) } }
          : {})
      };
      const records = await this.chunks(this.database())
        .aggregate<{
          _id: ObjectId;
          documentId: ObjectId;
          text: string;
          score: number;
          chunkIndex: number;
          pageNumber: number | null;
          lineStart?: number;
          lineEnd?: number;
          source: MongoChunk["source"];
        }>([
          {
            $vectorSearch: {
              index: options.indexName,
              path: "embedding",
              queryVector: options.queryVector,
              numCandidates: Math.max(options.topK * 20, 100),
              limit: options.topK,
              filter
            }
          },
          {
            $project: {
              documentId: 1,
              text: 1,
              chunkIndex: 1,
              pageNumber: 1,
              lineStart: 1,
              lineEnd: 1,
              source: 1,
              score: { $meta: "vectorSearchScore" }
            }
          }
        ])
        .toArray();

      return records.map((record) => ({
        chunkId: record._id.toHexString(),
        documentId: record.documentId.toHexString(),
        text: record.text,
        score: record.score,
        chunkIndex: record.chunkIndex,
        pageNumber: record.pageNumber,
        ...(record.lineStart === undefined ? {} : { lineStart: record.lineStart }),
        ...(record.lineEnd === undefined ? {} : { lineEnd: record.lineEnd }),
        source: record.source
      }));
    } catch (error) {
      if (error instanceof RepositoryUnavailableError) {
        throw error;
      }
      throw new VectorIndexUnavailableError();
    }
  }
}
