import { Router, type RequestHandler } from "express";

import { singleDocumentUpload } from "../middleware/upload.js";
import { tenantIdMiddleware } from "../middleware/tenant-id.js";
import type { DocumentController } from "./document.controller.js";

export function createDocumentRouter(
  controller: DocumentController,
  authenticate: RequestHandler
): Router {
  const router = Router();

  router.use("/api/v1/documents", tenantIdMiddleware, authenticate);
  router.post("/api/v1/documents", singleDocumentUpload, controller.upload);
  router.get("/api/v1/documents", controller.list);
  router.get("/api/v1/documents/:documentId", controller.get);
  router.delete("/api/v1/documents/:documentId", controller.delete);

  return router;
}
