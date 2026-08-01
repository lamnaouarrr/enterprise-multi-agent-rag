import { createChatProvider } from "../chat/chat-provider.js";
import { env } from "../config/env.js";
import { MongoConversationRepository } from "../conversations/mongo-conversation.repository.js";
import { initializeDocumentIndexes } from "../db/indexes.js";
import { connectMongo, disconnectMongo } from "../db/mongo.js";
import { MongoDocumentRepository } from "../documents/mongo-document.repository.js";
import { createEmbeddingProvider } from "../embeddings/embedding-provider.js";
import { RagService } from "../rag/rag.service.js";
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
  if (question.length > env.ragMaxQuestionChars) {
    throw new Error("Question exceeds the configured limit");
  }
  const documentId = validateDocumentId(stringArgument(args, "document"));
  const conversationId = validateDocumentId(stringArgument(args, "conversation"));
  const topK = integerArgument(args, "top-k", env.ragDefaultTopK, env.ragMaxTopK);

  const database = await connectMongo();
  if (!database) {
    throw new Error("MongoDB is not configured");
  }
  await initializeDocumentIndexes(database);
  const mongoRepository = new MongoDocumentRepository();
  const retriever = new RetrievalService(
    mongoRepository,
    createEmbeddingProvider(),
    env.mongodbVectorIndex
  );
  const service = new RagService(
    retriever,
    createChatProvider(),
    new MongoConversationRepository(),
    {
      maxContextCharacters: env.ragMaxContextChars,
      maxHistoryMessages: env.ragMaxHistoryMessages,
      temperature: env.ragTemperature
    }
  );
  const response = await service.ask({
    tenantId,
    ...(conversationId ? { conversationId } : {}),
    message: question,
    documentIds: documentId ? [documentId] : [],
    topK
  });

  process.stdout.write(
    `${JSON.stringify(
      {
        conversationId: response.conversationId,
        answer: response.answer,
        insufficientEvidence: response.insufficientEvidence,
        citations: response.citations.map((citation) => ({
          evidenceId: citation.evidenceId,
          documentId: citation.documentId,
          fileName: citation.fileName,
          pageNumber: citation.pageNumber,
          ...(citation.lineStart === undefined ? {} : { lineStart: citation.lineStart }),
          ...(citation.lineEnd === undefined ? {} : { lineEnd: citation.lineEnd }),
          excerpt: citation.excerpt
        })),
        metadata: response.metadata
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
