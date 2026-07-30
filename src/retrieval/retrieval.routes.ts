import { Router } from "express";

import { tenantIdMiddleware } from "../middleware/tenant-id.js";
import type { RetrievalController } from "./retrieval.controller.js";

export function createRetrievalRouter(controller: RetrievalController): Router {
  const router = Router();
  router.post("/api/v1/retrieval/search", tenantIdMiddleware, controller.search);
  return router;
}
