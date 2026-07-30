import { Router } from "express";

import { getMongoReadiness } from "../db/mongo.js";

export const healthRouter = Router();

healthRouter.get("/health", (request, response) => {
  response.status(200).json({
    status: "ok",
    service: "enterprise-multi-agent-rag",
    timestamp: new Date().toISOString(),
    requestId: request.requestId
  });
});

healthRouter.get("/ready", (request, response) => {
  const mongodb = getMongoReadiness();

  if (mongodb !== "ready") {
    response.status(503).json({
      status: "not_ready",
      checks: {
        mongodb
      },
      requestId: request.requestId
    });
    return;
  }

  response.status(200).json({
    status: "ready",
    checks: {
      mongodb
    },
    requestId: request.requestId
  });
});
