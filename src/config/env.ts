import "dotenv/config";

import { z } from "zod";

const logLevels = ["fatal", "error", "warn", "info", "debug", "trace", "silent"] as const;

function integerEnvironmentVariable(options: {
  name: string;
  defaultValue: number;
  minimum: number;
  maximum: number;
}) {
  return z
    .string()
    .default(String(options.defaultValue))
    .transform((value, context) => {
      const parsed = Number(value);

      if (
        !Number.isInteger(parsed) ||
        parsed < options.minimum ||
        parsed > options.maximum
      ) {
        context.addIssue({
          code: "custom",
          message: `${options.name} must be an integer between ${options.minimum} and ${options.maximum}`
        });

        return z.NEVER;
      }

      return parsed;
    });
}

const modelNamePattern = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/;
const indexNamePattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

const environmentSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: integerEnvironmentVariable({
      name: "PORT",
      defaultValue: 3000,
      minimum: 1,
      maximum: 65_535
    }),
    LOG_LEVEL: z.enum(logLevels).default("info"),
    MONGODB_URI: z.string().trim().optional(),
    MONGODB_DB_NAME: z.string().trim().min(1).default("enterprise_multi_agent_rag"),
    MAX_UPLOAD_SIZE_MB: integerEnvironmentVariable({
      name: "MAX_UPLOAD_SIZE_MB",
      defaultValue: 10,
      minimum: 1,
      maximum: 100
    }),
    CHUNK_SIZE_CHARS: integerEnvironmentVariable({
      name: "CHUNK_SIZE_CHARS",
      defaultValue: 1800,
      minimum: 1,
      maximum: 100_000
    }),
    CHUNK_OVERLAP_CHARS: integerEnvironmentVariable({
      name: "CHUNK_OVERLAP_CHARS",
      defaultValue: 250,
      minimum: 0,
      maximum: 99_999
    }),
    EMBEDDING_PROVIDER: z.literal("ollama").default("ollama"),
    OLLAMA_BASE_URL: z
      .url()
      .default("http://localhost:11434")
      .refine((value) => ["http:", "https:"].includes(new URL(value).protocol), {
        message: "OLLAMA_BASE_URL must use HTTP or HTTPS"
      }),
    OLLAMA_EMBEDDING_MODEL: z
      .string()
      .trim()
      .regex(modelNamePattern, "OLLAMA_EMBEDDING_MODEL is invalid")
      .default("embeddinggemma"),
    OLLAMA_REQUEST_TIMEOUT_MS: integerEnvironmentVariable({
      name: "OLLAMA_REQUEST_TIMEOUT_MS",
      defaultValue: 60_000,
      minimum: 100,
      maximum: 300_000
    }),
    EMBEDDING_BATCH_SIZE: integerEnvironmentVariable({
      name: "EMBEDDING_BATCH_SIZE",
      defaultValue: 20,
      minimum: 1,
      maximum: 100
    }),
    EMBEDDING_MAX_RETRIES: integerEnvironmentVariable({
      name: "EMBEDDING_MAX_RETRIES",
      defaultValue: 2,
      minimum: 0,
      maximum: 5
    }),
    RETRIEVAL_TOP_K: integerEnvironmentVariable({
      name: "RETRIEVAL_TOP_K",
      defaultValue: 5,
      minimum: 1,
      maximum: 100
    }),
    RETRIEVAL_MAX_TOP_K: integerEnvironmentVariable({
      name: "RETRIEVAL_MAX_TOP_K",
      defaultValue: 20,
      minimum: 1,
      maximum: 100
    }),
    MONGODB_VECTOR_INDEX: z
      .string()
      .trim()
      .regex(indexNamePattern, "MONGODB_VECTOR_INDEX is invalid")
      .default("chunks_vector_index")
  })
  .superRefine((value, context) => {
    if (value.NODE_ENV === "production" && !value.MONGODB_URI) {
      context.addIssue({
        code: "custom",
        path: ["MONGODB_URI"],
        message: "MONGODB_URI is required in production"
      });
    }

    if (value.CHUNK_OVERLAP_CHARS >= value.CHUNK_SIZE_CHARS) {
      context.addIssue({
        code: "custom",
        path: ["CHUNK_OVERLAP_CHARS"],
        message: "CHUNK_OVERLAP_CHARS must be smaller than CHUNK_SIZE_CHARS"
      });
    }

    if (value.RETRIEVAL_TOP_K > value.RETRIEVAL_MAX_TOP_K) {
      context.addIssue({
        code: "custom",
        path: ["RETRIEVAL_TOP_K"],
        message: "RETRIEVAL_TOP_K must not exceed RETRIEVAL_MAX_TOP_K"
      });
    }
  });

export function parseEnvironment(input: NodeJS.ProcessEnv) {
  const parsed = environmentSchema.safeParse(input);

  if (!parsed.success) {
    const message = parsed.error.issues
    .map((issue) => `${issue.path.join(".") || "environment"}: ${issue.message}`)
    .join("; ");

    throw new Error(`Invalid environment configuration: ${message}`);
  }

  return {
    nodeEnv: parsed.data.NODE_ENV,
    port: parsed.data.PORT,
    logLevel: parsed.data.LOG_LEVEL,
    mongodbUri: parsed.data.MONGODB_URI || undefined,
    mongodbDbName: parsed.data.MONGODB_DB_NAME,
    maxUploadSizeMb: parsed.data.MAX_UPLOAD_SIZE_MB,
    chunkSizeChars: parsed.data.CHUNK_SIZE_CHARS,
    chunkOverlapChars: parsed.data.CHUNK_OVERLAP_CHARS,
    embeddingProvider: parsed.data.EMBEDDING_PROVIDER,
    ollamaBaseUrl: parsed.data.OLLAMA_BASE_URL.replace(/\/+$/, ""),
    ollamaEmbeddingModel: parsed.data.OLLAMA_EMBEDDING_MODEL,
    ollamaRequestTimeoutMs: parsed.data.OLLAMA_REQUEST_TIMEOUT_MS,
    embeddingBatchSize: parsed.data.EMBEDDING_BATCH_SIZE,
    embeddingMaxRetries: parsed.data.EMBEDDING_MAX_RETRIES,
    retrievalTopK: parsed.data.RETRIEVAL_TOP_K,
    retrievalMaxTopK: parsed.data.RETRIEVAL_MAX_TOP_K,
    mongodbVectorIndex: parsed.data.MONGODB_VECTOR_INDEX
  } as const;
}

export const env = parseEnvironment(process.env);

export const isProduction = env.nodeEnv === "production";
export const isTest = env.nodeEnv === "test";
