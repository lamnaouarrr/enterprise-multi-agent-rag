import type { NextFunction, Request, Response } from "express";

import { AppError } from "../errors/app-error.js";

export function notFoundMiddleware(request: Request, _response: Response, next: NextFunction): void {
  next(
    new AppError({
      code: "NOT_FOUND",
      message: "Route not found",
      statusCode: 404
    })
  );
}
