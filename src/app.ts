import express from "express";

import { httpLogger } from "./config/logger.js";
import { errorHandlerMiddleware } from "./middleware/error-handler.js";
import { notFoundMiddleware } from "./middleware/not-found.js";
import { requestIdMiddleware } from "./middleware/request-id.js";
import { healthRouter } from "./routes/health.routes.js";
import type { DocumentRepository } from "./documents/document.repository.js";
import { MongoDocumentRepository } from "./documents/mongo-document.repository.js";
import { DocumentService } from "./documents/document.service.js";
import { DocumentController } from "./documents/document.controller.js";
import { createDocumentRouter } from "./documents/document.routes.js";
import type { DocumentParserRegistry } from "./ingestion/document-parser.js";
import type { EmbeddingRepository } from "./embeddings/embedding.repository.js";
import type { EmbeddingProvider } from "./embeddings/embedding.types.js";
import { createEmbeddingProvider } from "./embeddings/embedding-provider.js";
import { RetrievalService } from "./retrieval/retrieval.service.js";
import { RetrievalController } from "./retrieval/retrieval.controller.js";
import { createRetrievalRouter } from "./retrieval/retrieval.routes.js";

export interface CreateAppOptions {
  documentRepository?: DocumentRepository;
  documentParserRegistry?: DocumentParserRegistry;
  embeddingRepository?: EmbeddingRepository;
  embeddingProvider?: EmbeddingProvider;
}

export function createApp(options: CreateAppOptions = {}): express.Express {
  const application = express();
  const repository = options.documentRepository ?? new MongoDocumentRepository();
  const service = new DocumentService(repository, options.documentParserRegistry);
  const controller = new DocumentController(service);
  const embeddingRepository =
    options.embeddingRepository ?? new MongoDocumentRepository();
  const embeddingProvider = options.embeddingProvider ?? createEmbeddingProvider();
  const retrievalService = new RetrievalService(embeddingRepository, embeddingProvider);
  const retrievalController = new RetrievalController(retrievalService);

  application.disable("x-powered-by");

  application.use(express.json({ limit: "1mb" }));
  application.use(requestIdMiddleware);
  application.use(httpLogger);

  application.use(healthRouter);
  application.use(createDocumentRouter(controller));
  application.use(createRetrievalRouter(retrievalController));

  application.use(notFoundMiddleware);
  application.use(errorHandlerMiddleware);

  return application;
}

export const app = createApp();
