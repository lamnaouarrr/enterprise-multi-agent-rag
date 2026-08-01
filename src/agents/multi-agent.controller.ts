import type { Request, Response } from "express";

import { env } from "../config/env.js";
import { AppError } from "../errors/app-error.js";
import { createRagRequestSchema } from "../rag/rag.schemas.js";
import type { MultiAgentService } from "./multi-agent.service.js";

const requestSchema = createRagRequestSchema({
  maxQuestionChars: env.ragMaxQuestionChars,
  defaultTopK: env.ragDefaultTopK,
  maxTopK: env.ragMaxTopK
});

export class MultiAgentController {
  public constructor(private readonly service: MultiAgentService) {}

  public run = async (request: Request, response: Response): Promise<void> => {
    if (!request.tenantId) {
      throw new AppError({
        code: "TENANT_ID_REQUIRED",
        message: "x-tenant-id header is required",
        statusCode: 400
      });
    }
    const parsed = requestSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new AppError({
        code: "INVALID_AGENT_RUN_REQUEST",
        message: "Agent run request is invalid",
        statusCode: 400
      });
    }
    const result = await this.service.run({
      tenantId: request.tenantId,
      ...(parsed.data.conversationId ? { conversationId: parsed.data.conversationId } : {}),
      message: parsed.data.message,
      documentIds: parsed.data.documentIds,
      topK: parsed.data.topK,
      ...(request.abortSignal ? { signal: request.abortSignal } : {})
    });
    response.status(200).json({ ...result, requestId: request.requestId });
  };
}
