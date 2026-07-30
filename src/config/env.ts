import "dotenv/config";

import { z } from "zod";

const logLevels = ["fatal", "error", "warn", "info", "debug", "trace", "silent"] as const;

const environmentSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z
      .string()
      .default("3000")
      .transform((value, context) => {
        const port = Number.parseInt(value, 10);

        if (!Number.isInteger(port) || port < 1 || port > 65_535) {
          context.addIssue({
            code: "custom",
            message: "PORT must be an integer between 1 and 65535"
          });

          return z.NEVER;
        }

        return port;
      }),
    LOG_LEVEL: z.enum(logLevels).default("info"),
    MONGODB_URI: z.string().trim().optional(),
    MONGODB_DB_NAME: z.string().trim().min(1).default("enterprise_multi_agent_rag")
  })
  .superRefine((value, context) => {
    if (value.NODE_ENV === "production" && !value.MONGODB_URI) {
      context.addIssue({
        code: "custom",
        path: ["MONGODB_URI"],
        message: "MONGODB_URI is required in production"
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
  mongodbDbName: parsedEnvironment.data.MONGODB_DB_NAME
} as const;

export const isProduction = env.nodeEnv === "production";
export const isTest = env.nodeEnv === "test";
