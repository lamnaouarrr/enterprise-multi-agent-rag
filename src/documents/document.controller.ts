import type { Request, Response } from "express";

import { AppError } from "../errors/app-error.js";
import { documentIdSchema, listDocumentsQuerySchema } from "./document.schemas.js";
import type { DocumentService } from "./document.service.js";

function tenantIdFromRequest(request: Request): string {
  if (!request.tenantId) {
    throw new AppError({
      code: "TENANT_ID_REQUIRED",
      message: "x-tenant-id header is required",
      statusCode: 400
    });
  }

  return request.tenantId;
}

function documentIdFromRequest(request: Request): string {
  const parsed = documentIdSchema.safeParse(request.params.documentId);

  if (!parsed.success) {
    throw new AppError({
      code: "INVALID_DOCUMENT_ID",
      message: "Document ID is invalid",
      statusCode: 400
    });
  }

  return parsed.data;
}

export class DocumentController {
  public constructor(private readonly service: DocumentService) {}

  public upload = async (request: Request, response: Response): Promise<void> => {
    const document = await this.service.upload(tenantIdFromRequest(request), request.file);
    response.status(201).json({ document, requestId: request.requestId });
  };

  public list = async (request: Request, response: Response): Promise<void> => {
    const parsed = listDocumentsQuerySchema.safeParse(request.query);

    if (!parsed.success) {
      throw new AppError({
        code: "VALIDATION_ERROR",
        message: "Invalid pagination or status query",
        statusCode: 400
      });
    }

    const result = await this.service.list(tenantIdFromRequest(request), {
      page: parsed.data.page,
      limit: parsed.data.limit,
      ...(parsed.data.status ? { status: parsed.data.status } : {})
    });
    response.status(200).json({ ...result, requestId: request.requestId });
  };

  public get = async (request: Request, response: Response): Promise<void> => {
    const document = await this.service.get(
      tenantIdFromRequest(request),
      documentIdFromRequest(request)
    );
    response.status(200).json({ document, requestId: request.requestId });
  };

  public delete = async (request: Request, response: Response): Promise<void> => {
    await this.service.delete(tenantIdFromRequest(request), documentIdFromRequest(request));
    response.status(204).send();
  };
}
