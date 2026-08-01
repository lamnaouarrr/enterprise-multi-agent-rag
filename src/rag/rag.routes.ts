import { Router, type RequestHandler } from "express";

import { tenantIdMiddleware } from "../middleware/tenant-id.js";
import type { RagController } from "./rag.controller.js";

export function createRagRouter(controller: RagController, authenticate: RequestHandler): Router {
  const router = Router();
  router.post("/api/v1/chat", tenantIdMiddleware, authenticate, controller.ask);
  return router;
}
