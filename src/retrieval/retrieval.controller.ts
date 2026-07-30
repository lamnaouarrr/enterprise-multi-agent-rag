import type { Request, Response } from "express";

import { env } from "../config/env.js";
import { AppError } from "../errors/app-error.js";
import { createRetrievalSearchSchema } from "./retrieval.schemas.js";
import type { RetrievalService } from "./retrieval.service.js";

const searchSchema = createRetrievalSearchSchema(env.retrievalMaxTopK, env.retrievalTopK);

export class RetrievalController {
  public constructor(private readonly service: RetrievalService) {}

  public search = async (request: Request, response: Response): Promise<void> => {
    const parsed = searchSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new AppError({
        code: "INVALID_RETRIEVAL_REQUEST",
        message: "Retrieval request is invalid",
        statusCode: 400
      });
    }
    if (!request.tenantId) {
      throw new AppError({
        code: "TENANT_ID_REQUIRED",
        message: "x-tenant-id header is required",
        statusCode: 400
      });
    }
    const result = await this.service.search({
      tenantId: request.tenantId,
      query: parsed.data.query,
      topK: parsed.data.topK,
      documentIds: parsed.data.documentIds
    });
    response.status(200).json({ ...result, requestId: request.requestId });
  };
}
