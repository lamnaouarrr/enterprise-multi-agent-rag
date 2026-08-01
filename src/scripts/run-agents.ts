import { MongoAgentRunRepository } from "../agents/mongo-agent-run.repository.js";
import { MultiAgentService } from "../agents/multi-agent.service.js";
import { createChatProvider } from "../chat/chat-provider.js";
import { env } from "../config/env.js";
import { MongoConversationRepository } from "../conversations/mongo-conversation.repository.js";
import { initializeDocumentIndexes } from "../db/indexes.js";
import { connectMongo, disconnectMongo } from "../db/mongo.js";
import { MongoDocumentRepository } from "../documents/mongo-document.repository.js";
import { createEmbeddingProvider } from "../embeddings/embedding-provider.js";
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
  const question = stringArgument(args, "question", true) ?? "";
  const documentId = validateDocumentId(stringArgument(args, "document"));
  const conversationId = validateDocumentId(stringArgument(args, "conversation"));
  const topK = integerArgument(args, "top-k", env.ragDefaultTopK, env.ragMaxTopK);
  const database = await connectMongo();
  if (!database) throw new Error("MongoDB is not configured");
  await initializeDocumentIndexes(database);
  const documentRepository = new MongoDocumentRepository();
  const service = new MultiAgentService(
    new RetrievalService(
      documentRepository,
      createEmbeddingProvider(),
      env.mongodbVectorIndex
    ),
    createChatProvider(),
    new MongoConversationRepository(),
    new MongoAgentRunRepository(),
    {
      maxContextCharacters: env.ragMaxContextChars,
      maxHistoryMessages: env.ragMaxHistoryMessages,
      temperature: env.ragTemperature
    }
  );
  const result = await service.run({
    tenantId,
    ...(conversationId ? { conversationId } : {}),
    message: question,
    documentIds: documentId ? [documentId] : [],
    topK
  });
  process.stdout.write(
    `${JSON.stringify(
      {
        runId: result.runId,
        conversationId: result.conversationId,
        answer: result.answer,
        insufficientEvidence: result.insufficientEvidence,
        citations: result.citations.map((citation) => ({
          evidenceId: citation.evidenceId,
          documentId: citation.documentId,
          fileName: citation.fileName,
          pageNumber: citation.pageNumber,
          excerpt: citation.excerpt
        })),
        metadata: result.metadata
      },
      null,
      2
    )}\n`
  );
}

main()
  .catch(reportCliError)
  .finally(async () => {
    await disconnectMongo();
  });
