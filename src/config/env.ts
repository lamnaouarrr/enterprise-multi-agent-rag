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
    })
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
  });

const parsedEnvironment = environmentSchema.safeParse(process.env);

if (!parsedEnvironment.success) {
  const message = parsedEnvironment.error.issues
    .map((issue) => `${issue.path.join(".") || "environment"}: ${issue.message}`)
    .join("; ");

  throw new Error(`Invalid environment configuration: ${message}`);
}

export const env = {
  nodeEnv: parsedEnvironment.data.NODE_ENV,
  port: parsedEnvironment.data.PORT,
  logLevel: parsedEnvironment.data.LOG_LEVEL,
  mongodbUri: parsedEnvironment.data.MONGODB_URI || undefined,
  mongodbDbName: parsedEnvironment.data.MONGODB_DB_NAME,
  maxUploadSizeMb: parsedEnvironment.data.MAX_UPLOAD_SIZE_MB,
  chunkSizeChars: parsedEnvironment.data.CHUNK_SIZE_CHARS,
  chunkOverlapChars: parsedEnvironment.data.CHUNK_OVERLAP_CHARS
} as const;

export const isProduction = env.nodeEnv === "production";
export const isTest = env.nodeEnv === "test";
