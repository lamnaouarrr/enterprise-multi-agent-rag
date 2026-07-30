import type { NextFunction, Request, Response } from "express";

import { AppError } from "../errors/app-error.js";

const tenantIdPattern = /^[A-Za-z0-9_.-]{1,100}$/;

export function tenantIdMiddleware(
  request: Request,
  _response: Response,
  next: NextFunction
): void {
  const rawTenantId = request.header("x-tenant-id");

  if (rawTenantId === undefined) {
    next(
      new AppError({
        code: "TENANT_ID_REQUIRED",
        message: "x-tenant-id header is required",
        statusCode: 400
      })
    );
    return;
  }

  const tenantId = rawTenantId.trim();

  if (!tenantIdPattern.test(tenantId)) {
    next(
      new AppError({
        code: "INVALID_TENANT_ID",
        message: "x-tenant-id header is invalid",
        statusCode: 400
      })
    );
    return;
  }

  request.tenantId = tenantId;
  next();
}
