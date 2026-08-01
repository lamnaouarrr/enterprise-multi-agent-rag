import { Router, type RequestHandler } from "express";

import { tenantIdMiddleware } from "../middleware/tenant-id.js";
import type { MultiAgentController } from "./multi-agent.controller.js";

export function createMultiAgentRouter(
  controller: MultiAgentController,
  authenticate: RequestHandler
): Router {
  const router = Router();
  router.post("/api/v1/agent-runs", tenantIdMiddleware, authenticate, controller.run);
  return router;
}
