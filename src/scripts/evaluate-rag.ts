import { createChatProvider } from "../chat/chat-provider.js";
import { env } from "../config/env.js";
import { connectMongo, disconnectMongo } from "../db/mongo.js";
import { MongoDocumentRepository } from "../documents/mongo-document.repository.js";
import { createEmbeddingProvider } from "../embeddings/embedding-provider.js";
import { evaluationCases } from "../evaluation/evaluation-cases.js";
import { TransientConversationRepository } from "../evaluation/transient-conversation.repository.js";
import { RagService } from "../rag/rag.service.js";
import { RetrievalService } from "../retrieval/retrieval.service.js";
import {
  parseCliArguments,
  reportCliError,
  stringArgument,
  validateTenantId
} from "./cli-utils.js";

async function main(): Promise<void> {
  const args = parseCliArguments(process.argv.slice(2));
  const tenantId = validateTenantId(stringArgument(args, "tenant", true) ?? "");
  const database = await connectMongo();
  if (!database) {
    throw new Error("MongoDB is not configured");
  }
  const repository = new MongoDocumentRepository();
  const service = new RagService(
    new RetrievalService(repository, createEmbeddingProvider(), env.mongodbVectorIndex),
    createChatProvider(),
    new TransientConversationRepository(),
    {
      maxContextCharacters: env.ragMaxContextChars,
      maxHistoryMessages: 0,
      temperature: env.ragTemperature
    }
  );

  let retrievalHits = 0;
  let citationValid = 0;
  let refusalCorrect = 0;
  let grounded = 0;
  let totalLatencyMs = 0;
  let totalRetrievalCount = 0;
  let totalPromptTokens = 0;
  let totalCompletionTokens = 0;

  for (const testCase of evaluationCases) {
    const response = await service.ask({
      tenantId,
      message: testCase.question,
      documentIds: [],
      topK: env.ragDefaultTopK
    });
    const evidence = response.citations.map((citation) => citation.excerpt.toLowerCase()).join(" ");
    const termsFound = testCase.expectedTerms.every((term) =>
      evidence.includes(term.toLowerCase())
    );
    if (testCase.expectedTerms.length > 0 && termsFound) retrievalHits += 1;
    if (response.citations.every((citation) => /^E[1-9][0-9]*$/.test(citation.evidenceId))) {
      citationValid += 1;
    }
    if (response.insufficientEvidence === testCase.expectInsufficientEvidence) {
      refusalCorrect += 1;
    }
    if (response.insufficientEvidence || termsFound) grounded += 1;
    totalLatencyMs += response.metadata.latencyMs;
    totalRetrievalCount += response.metadata.retrievalCount;
    totalPromptTokens += response.metadata.promptTokens ?? 0;
    totalCompletionTokens += response.metadata.completionTokens ?? 0;
  }

  const answerableWithTerms = evaluationCases.filter(
    (testCase) => testCase.expectedTerms.length > 0
  ).length;
  process.stdout.write(
    `${JSON.stringify(
      {
        cases: evaluationCases.length,
        deterministicMetrics: {
          retrievalHitRate: retrievalHits / answerableWithTerms,
          citationValidityRate: citationValid / evaluationCases.length,
          insufficientEvidenceAccuracy: refusalCorrect / evaluationCases.length,
          basicGroundednessRate: grounded / evaluationCases.length,
          averageLatencyMs: totalLatencyMs / evaluationCases.length,
          averageRetrievalCount: totalRetrievalCount / evaluationCases.length,
          averagePromptTokens: totalPromptTokens / evaluationCases.length,
          averageCompletionTokens: totalCompletionTokens / evaluationCases.length
        },
        note: "These deterministic checks do not replace subjective answer-quality review."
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
