import express from "express";
import helmet from "helmet";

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
import type { ChatProvider } from "./chat/chat.types.js";
import { createChatProvider } from "./chat/chat-provider.js";
import type { ConversationRepository } from "./conversations/conversation.repository.js";
import { MongoConversationRepository } from "./conversations/mongo-conversation.repository.js";
import { RagService, type EvidenceRetriever } from "./rag/rag.service.js";
import { RagController } from "./rag/rag.controller.js";
import { createRagRouter } from "./rag/rag.routes.js";
import { env } from "./config/env.js";
import type { AgentRunRepository } from "./agents/agent-run.repository.js";
import { MongoAgentRunRepository } from "./agents/mongo-agent-run.repository.js";
import { MultiAgentService } from "./agents/multi-agent.service.js";
import { MultiAgentController } from "./agents/multi-agent.controller.js";
import { createMultiAgentRouter } from "./agents/multi-agent.routes.js";
import type { ApiKeyRepository } from "./auth/api-key.repository.js";
import { MongoApiKeyRepository } from "./auth/mongo-api-key.repository.js";
import { createApiKeyAuthMiddleware } from "./middleware/api-key-auth.js";
import {
  createCorsMiddleware,
  createRateLimitMiddleware,
  createRequestTimeoutMiddleware
} from "./middleware/security.js";

export interface CreateAppOptions {
  documentRepository?: DocumentRepository;
  documentParserRegistry?: DocumentParserRegistry;
  embeddingRepository?: EmbeddingRepository;
  embeddingProvider?: EmbeddingProvider;
  chatProvider?: ChatProvider;
  conversationRepository?: ConversationRepository;
  evidenceRetriever?: EvidenceRetriever;
  agentRunRepository?: AgentRunRepository;
  apiKeyRepository?: ApiKeyRepository;
  authRequired?: boolean;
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
  const chatProvider = options.chatProvider ?? createChatProvider();
  const conversationRepository =
    options.conversationRepository ?? new MongoConversationRepository();
  const ragService = new RagService(
    options.evidenceRetriever ?? retrievalService,
    chatProvider,
    conversationRepository,
    {
      maxContextCharacters: env.ragMaxContextChars,
      maxHistoryMessages: env.ragMaxHistoryMessages,
      temperature: env.ragTemperature
    }
  );
  const ragController = new RagController(ragService);
  const multiAgentService = new MultiAgentService(
    options.evidenceRetriever ?? retrievalService,
    chatProvider,
    conversationRepository,
    options.agentRunRepository ?? new MongoAgentRunRepository(),
    {
      maxContextCharacters: env.ragMaxContextChars,
      maxHistoryMessages: env.ragMaxHistoryMessages,
      temperature: env.ragTemperature
    }
  );
  const multiAgentController = new MultiAgentController(multiAgentService);
  const authenticate = createApiKeyAuthMiddleware({
    required: options.authRequired ?? env.authRequired,
    repository: options.apiKeyRepository ?? new MongoApiKeyRepository()
  });

  application.disable("x-powered-by");
  application.set("trust proxy", env.trustProxy);

  application.use(requestIdMiddleware);
  application.use(helmet());
  application.use(createCorsMiddleware(env.corsAllowedOrigins));
  application.use(createRequestTimeoutMiddleware(env.requestTimeoutMs));
  application.use(httpLogger);
  application.use(
    createRateLimitMiddleware({
      windowMs: env.rateLimitWindowMs,
      limit: env.rateLimitMax
    })
  );
  application.use(express.json({ limit: "1mb" }));

  application.use(healthRouter);
  application.use(createDocumentRouter(controller, authenticate));
  application.use(createRetrievalRouter(retrievalController, authenticate));
  application.use(createRagRouter(ragController, authenticate));
  application.use(createMultiAgentRouter(multiAgentController, authenticate));

  application.use(notFoundMiddleware);
  application.use(errorHandlerMiddleware);

  return application;
}

export const app = createApp();
