import { Readable } from "node:stream";

import { env } from "../config/env.js";
import { initializeDocumentIndexes } from "../db/indexes.js";
import { connectMongo, disconnectMongo } from "../db/mongo.js";
import { MongoDocumentRepository } from "../documents/mongo-document.repository.js";
import { DocumentService } from "../documents/document.service.js";
import { EmbeddingBackfillService } from "../embeddings/embedding-backfill.service.js";
import { createEmbeddingProvider } from "../embeddings/embedding-provider.js";
import { evaluationDocuments } from "../evaluation/evaluation-documents.js";
import { calculateSha256 } from "../ingestion/checksum.js";
import {
  parseCliArguments,
  reportCliError,
  stringArgument,
  validateTenantId
} from "./cli-utils.js";

function uploadFile(document: (typeof evaluationDocuments)[number]): Express.Multer.File {
  const buffer = Buffer.from(document.content, "utf8");
  return {
    fieldname: "file",
    originalname: document.fileName,
    encoding: "7bit",
    mimetype: "text/plain",
    size: buffer.length,
    stream: Readable.from(buffer),
    destination: "",
    filename: document.fileName,
    path: "",
    buffer
  };
}

async function main(): Promise<void> {
  const args = parseCliArguments(process.argv.slice(2));
  const tenantId = validateTenantId(stringArgument(args, "tenant", true) ?? "");
  const database = await connectMongo();
  if (!database) throw new Error("MongoDB is not configured");
  await initializeDocumentIndexes(database);
  const repository = new MongoDocumentRepository();
  const service = new DocumentService(repository);
  const documentIds: string[] = [];

  for (const document of evaluationDocuments) {
    const file = uploadFile(document);
    const existing = await repository.findByChecksum(tenantId, calculateSha256(file.buffer));
    if (existing) {
      documentIds.push(existing.id);
      continue;
    }
    const created = await service.upload(tenantId, file);
    documentIds.push(created.id);
  }

  const summary = await new EmbeddingBackfillService(
    repository,
    createEmbeddingProvider()
  ).run({
    tenantId,
    batchSize: env.embeddingBatchSize,
    dryRun: false,
    force: false
  });
  if (summary.failedChunks > 0) {
    throw new Error("Evaluation embedding backfill was incomplete");
  }
  process.stdout.write(
    `${JSON.stringify({
      tenantId,
      documentIds,
      documents: documentIds.length,
      embeddedChunks: summary.embeddedChunks,
      skippedChunks: summary.skippedChunks,
      dimensions: summary.dimensions
    })}\n`
  );
}

main()
  .catch(reportCliError)
  .finally(async () => {
    await disconnectMongo();
  });
