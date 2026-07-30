import { env } from "../config/env.js";
import { connectMongo, disconnectMongo, isMongoConfigured } from "../db/mongo.js";
import { MongoDocumentRepository } from "../documents/mongo-document.repository.js";
import { EmbeddingBackfillService } from "../embeddings/embedding-backfill.service.js";
import { createEmbeddingProvider } from "../embeddings/embedding-provider.js";
import { AppError } from "../errors/app-error.js";
import {
  flagArgument,
  integerArgument,
  parseCliArguments,
  reportCliError,
  stringArgument,
  validateDocumentId,
  validateTenantId
} from "./cli-utils.js";

async function main(): Promise<void> {
  const args = parseCliArguments(process.argv.slice(2));
  const tenantId = validateTenantId(stringArgument(args, "tenant", true) ?? "");
  const documentId = validateDocumentId(stringArgument(args, "document"));
  const batchSize = integerArgument(args, "batch-size", env.embeddingBatchSize, 100);
  const dryRun = flagArgument(args, "dry-run");
  const force = flagArgument(args, "force");

  if (!isMongoConfigured()) {
    throw new AppError({
      code: "DATABASE_NOT_READY",
      message: "MongoDB is not configured",
      statusCode: 503
    });
  }

  await connectMongo();
  try {
    const service = new EmbeddingBackfillService(
      new MongoDocumentRepository(),
      createEmbeddingProvider()
    );
    const summary = await service.run({
      tenantId,
      ...(documentId ? { documentId } : {}),
      batchSize,
      dryRun,
      force
    });
    process.stdout.write(`${JSON.stringify(summary)}\n`);
    if (summary.failedChunks > 0) {
      process.exitCode = 1;
    }
  } finally {
    await disconnectMongo();
  }
}

main().catch(reportCliError);
