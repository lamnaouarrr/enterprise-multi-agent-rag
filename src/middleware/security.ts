import cors, { type CorsOptions } from "cors";
import type { RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";

import { AppError } from "../errors/app-error.js";

export function createCorsOptions(allowedOrigins: readonly string[]): CorsOptions {
  const allowed = new Set(allowedOrigins);
  return {
    credentials: false,
    methods: ["GET", "POST", "DELETE", "OPTIONS"],
    allowedHeaders: ["content-type", "x-tenant-id", "x-request-id", "x-api-key"],
    exposedHeaders: ["x-request-id", "ratelimit", "ratelimit-policy"],
    maxAge: 600,
    origin(origin, callback) {
      if (!origin || allowed.has(origin)) {
        callback(null, true);
        return;
      }
      callback(
        new AppError({
          code: "CORS_ORIGIN_DENIED",
          message: "Origin is not allowed",
          statusCode: 403
        })
      );
    }
  };
}

export function createCorsMiddleware(allowedOrigins: readonly string[]): RequestHandler {
  return cors(createCorsOptions(allowedOrigins));
}

export function createRateLimitMiddleware(options: {
  windowMs: number;
  limit: number;
}): RequestHandler {
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skip: (request) => request.path === "/health" || request.path === "/ready",
    handler: (_request, _response, next) => {
      next(
        new AppError({
          code: "RATE_LIMIT_EXCEEDED",
          message: "Too many requests",
          statusCode: 429
        })
      );
    }
  });
}

export function createRequestTimeoutMiddleware(timeoutMs: number): RequestHandler {
  return (request, response, next) => {
    const controller = new AbortController();
    request.abortSignal = controller.signal;
    const timeout = setTimeout(() => {
      controller.abort();
      if (!response.headersSent) {
        response.status(408).json({
          error: {
            code: "REQUEST_TIMEOUT",
            message: "Request timed out",
            requestId: request.requestId
          }
        });
      }
    }, timeoutMs);
    timeout.unref();

    const clear = () => clearTimeout(timeout);
    response.once("finish", clear);
    response.once("close", () => {
      clear();
      if (!response.writableEnded) controller.abort();
    });
    next();
  };
}
