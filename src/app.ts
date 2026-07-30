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

export interface CreateAppOptions {
  documentRepository?: DocumentRepository;
  documentParserRegistry?: DocumentParserRegistry;
}

export function createApp(options: CreateAppOptions = {}): express.Express {
  const application = express();
  const repository = options.documentRepository ?? new MongoDocumentRepository();
  const service = new DocumentService(repository, options.documentParserRegistry);
  const controller = new DocumentController(service);

  application.disable("x-powered-by");

  application.use(express.json({ limit: "1mb" }));
  application.use(requestIdMiddleware);
  application.use(httpLogger);

  application.use(healthRouter);
  application.use(createDocumentRouter(controller));

  application.use(notFoundMiddleware);
  application.use(errorHandlerMiddleware);

  return application;
}

export const app = createApp();
