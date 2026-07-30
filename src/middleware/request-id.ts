import { randomUUID } from "node:crypto";

import type { NextFunction, Request, Response } from "express";

const requestIdPattern = /^[A-Za-z0-9._:-]{1,128}$/;

function readHeaderValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }

  return value;
}

export function isValidRequestId(value: string): boolean {
  return requestIdPattern.test(value);
}

export function requestIdMiddleware(request: Request, response: Response, next: NextFunction): void {
  const suppliedRequestId = readHeaderValue(request.headers["x-request-id"]);
  const requestId =
    suppliedRequestId && isValidRequestId(suppliedRequestId) ? suppliedRequestId : randomUUID();

  request.requestId = requestId;
  request.id = requestId;
  response.setHeader("x-request-id", requestId);

  next();
}
