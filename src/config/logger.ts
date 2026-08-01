import type { IncomingMessage } from "node:http";

import pino from "pino";
import { pinoHttp, type Options as PinoHttpOptions } from "pino-http";

import { env, isTest } from "./env.js";

const redactPaths = [
  "req.headers.authorization",
  "req.headers.cookie",
  "req.headers.x-api-key",
  "res.headers.set-cookie",
  "*.authorization",
  "*.cookie",
  "*.x-api-key",
  "*.set-cookie"
];

export const logger = pino({
  level: isTest ? "silent" : env.logLevel,
  redact: {
    paths: redactPaths,
    censor: "[redacted]"
  }
});

function requestIdFromMessage(request: IncomingMessage): string | undefined {
  const requestWithPossibleId = request as IncomingMessage & { id?: unknown };
  return typeof requestWithPossibleId.id === "string" ? requestWithPossibleId.id : undefined;
}

const httpLoggerOptions: PinoHttpOptions = {
  logger,
  customProps: (request) => ({
    requestId: requestIdFromMessage(request)
  }),
  redact: {
    paths: redactPaths,
    censor: "[redacted]"
  }
};

export const httpLogger = pinoHttp(httpLoggerOptions);
