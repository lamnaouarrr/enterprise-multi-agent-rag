import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";

import { logger } from "../config/logger.js";
import { AppError } from "../errors/app-error.js";
import { isProduction } from "../config/env.js";

function toAppError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }

  if (error instanceof ZodError) {
    return new AppError({
      code: "VALIDATION_ERROR",
      message: "Invalid request",
      statusCode: 400
    });
  }

  return new AppError({
    code: "INTERNAL_SERVER_ERROR",
    message: "Internal server error",
    statusCode: 500,
    expose: false
  });
}

export const errorHandlerMiddleware: ErrorRequestHandler = (error, request, response, _next) => {
  if (response.headersSent) {
    _next(error);
    return;
  }
  const appError = toAppError(error);

  if (appError.statusCode >= 500) {
    logger.error(
      {
        err: error,
        requestId: request.requestId,
        path: request.path,
        method: request.method
      },
      "Request failed"
    );
  }

  const body: {
    error: {
      code: string;
      message: string;
      requestId: string;
      stack?: string;
      details?: Readonly<Record<string, unknown>>;
    };
  } = {
    error: {
      code: appError.code,
      message: appError.expose ? appError.message : "Internal server error",
      requestId: request.requestId
    }
  };

  if (appError.expose && appError.details) {
    body.error.details = appError.details;
  }

  if (!isProduction && appError.expose && appError.stack) {
    body.error.stack = appError.stack;
  }

  response.status(appError.statusCode).json(body);
};
