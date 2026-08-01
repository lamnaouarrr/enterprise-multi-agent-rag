import type { RequestHandler } from "express";

import {
  ApiKeyRepositoryUnavailableError,
  type ApiKeyRepository
} from "../auth/api-key.repository.js";
import { apiKeyPattern, hashApiKey } from "../auth/api-key.js";
import { AppError } from "../errors/app-error.js";

export function createApiKeyAuthMiddleware(options: {
  required: boolean;
  repository: ApiKeyRepository;
}): RequestHandler {
  return async (request, _response, next) => {
    if (!options.required) {
      next();
      return;
    }
    const apiKey = request.header("x-api-key");
    if (!apiKey) {
      next(
        new AppError({
          code: "API_KEY_REQUIRED",
          message: "x-api-key header is required",
          statusCode: 401
        })
      );
      return;
    }
    if (!apiKeyPattern.test(apiKey) || !request.tenantId) {
      next(
        new AppError({
          code: "INVALID_API_KEY",
          message: "API key is invalid",
          statusCode: 401
        })
      );
      return;
    }
    try {
      const active = await options.repository.isActive(request.tenantId, hashApiKey(apiKey));
      if (!active) {
        next(
          new AppError({
            code: "INVALID_API_KEY",
            message: "API key is invalid",
            statusCode: 401
          })
        );
        return;
      }
      next();
    } catch (error) {
      if (error instanceof ApiKeyRepositoryUnavailableError) {
        next(
          new AppError({
            code: "DATABASE_NOT_READY",
            message: "Authentication database is unavailable",
            statusCode: 503
          })
        );
        return;
      }
      next(error);
    }
  };
}
