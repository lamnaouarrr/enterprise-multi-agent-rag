import { env } from "../config/env.js";
import { connectMongo, disconnectMongo, isMongoConfigured } from "../db/mongo.js";
import { MongoDocumentRepository } from "../documents/mongo-document.repository.js";
import { createEmbeddingProvider } from "../embeddings/embedding-provider.js";
import { AppError } from "../errors/app-error.js";
import { RetrievalService } from "../retrieval/retrieval.service.js";
import {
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
  const query = stringArgument(args, "query", true) ?? "";
  if (query.length > 2_000) {
    throw new AppError({
      code: "INVALID_RETRIEVAL_REQUEST",
      message: "Query is too long",
      statusCode: 400
    });
  }
  const topK = integerArgument(args, "top-k", env.retrievalTopK, env.retrievalMaxTopK);
  const documentId = validateDocumentId(stringArgument(args, "document"));
  if (!isMongoConfigured()) {
    throw new AppError({
      code: "DATABASE_NOT_READY",
      message: "MongoDB is not configured",
      statusCode: 503
    });
  }

  await connectMongo();
  try {
    const service = new RetrievalService(
      new MongoDocumentRepository(),
      createEmbeddingProvider()
    );
    const result = await service.search({
      tenantId,
      query,
      topK,
      documentIds: documentId ? [documentId] : []
    });
    const output = {
      provider: result.provider,
      model: result.model,
      results: result.results.map((item) => ({
        chunkId: item.chunkId,
        documentId: item.documentId,
        score: item.score,
        pageNumber: item.pageNumber,
        source: item.source,
        excerpt: item.text.slice(0, 160)
      }))
    };
    process.stdout.write(`${JSON.stringify(output, null, 2)}\n`);
  } finally {
    await disconnectMongo();
  }
}

main().catch(reportCliError);
