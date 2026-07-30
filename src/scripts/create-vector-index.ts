import { env } from "../config/env.js";
import { connectMongo, disconnectMongo, isMongoConfigured } from "../db/mongo.js";
import { ensureVectorIndex } from "../db/vector-index.js";
import { createEmbeddingProvider } from "../embeddings/embedding-provider.js";
import { AppError } from "../errors/app-error.js";
import {
  integerArgument,
  parseCliArguments,
  reportCliError
} from "./cli-utils.js";

async function main(): Promise<void> {
  const args = parseCliArguments(process.argv.slice(2));
  let dimensions: number | undefined;
  if (args.has("dimensions")) {
    dimensions = integerArgument(args, "dimensions", 1, 100_000);
  } else {
    const health = await createEmbeddingProvider().healthCheck();
    if (health.status !== "ready" || !health.dimensions) {
      throw new AppError({
        code: "EMBEDDING_PROVIDER_UNAVAILABLE",
        message: "Ollama cannot verify vector dimensions",
        statusCode: 503
      });
    }
    dimensions = health.dimensions;
  }
  if (!isMongoConfigured()) {
    throw new AppError({
      code: "DATABASE_NOT_READY",
      message: "MongoDB is not configured",
      statusCode: 503
    });
  }

  const database = await connectMongo();
  if (!database) {
    throw new AppError({
      code: "DATABASE_NOT_READY",
      message: "MongoDB is unavailable",
      statusCode: 503
    });
  }
  try {
    const status = await ensureVectorIndex(database, env.mongodbVectorIndex, dimensions);
    process.stdout.write(`${JSON.stringify({ status, dimensions })}\n`);
  } finally {
    await disconnectMongo();
  }
}

main().catch(reportCliError);
