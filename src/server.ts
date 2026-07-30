import http from "node:http";

import { app } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { connectMongo, disconnectMongo, isMongoConfigured } from "./db/mongo.js";
import { initializeDocumentIndexes } from "./db/indexes.js";

let isShuttingDown = false;

const server = http.createServer(app);

async function start(): Promise<void> {
  if (isMongoConfigured()) {
    const database = await connectMongo();
    if (database) {
      await initializeDocumentIndexes(database);
      logger.info("MongoDB document indexes initialized");
    }
  } else {
    logger.warn("MongoDB is not configured; readiness will report not_ready");
  }

  server.listen(env.port, () => {
    logger.info({ port: env.port, environment: env.nodeEnv }, "HTTP server listening");
  });
}

async function closeServer(): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
}

async function shutdown(signal: NodeJS.Signals): Promise<void> {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;
  logger.info({ signal }, "Shutdown started");

  try {
    await closeServer();
    await disconnectMongo();
    logger.info("Shutdown completed");
    process.exitCode = 0;
  } catch (error) {
    logger.error({ err: error }, "Shutdown failed");
    process.exitCode = 1;
  }
}

process.on("SIGINT", (signal) => {
  void shutdown(signal);
});

process.on("SIGTERM", (signal) => {
  void shutdown(signal);
});

start().catch((error: unknown) => {
  logger.fatal({ err: error }, "Failed to start server");
  process.exitCode = 1;
});
