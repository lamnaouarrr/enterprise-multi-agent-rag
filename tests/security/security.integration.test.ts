import express from "express";
import request from "supertest";

import { generateApiKey, hashApiKey } from "../../src/auth/api-key.js";
import { createApp } from "../../src/app.js";
import { errorHandlerMiddleware } from "../../src/middleware/error-handler.js";
import { requestIdMiddleware } from "../../src/middleware/request-id.js";
import {
  createRateLimitMiddleware,
  createRequestTimeoutMiddleware
} from "../../src/middleware/security.js";
import { InMemoryApiKeyRepository } from "../support/in-memory-api-key.repository.js";
import { InMemoryDocumentRepository } from "../support/in-memory-document.repository.js";

interface ErrorBody {
  error: { code: string; requestId: string };
}

describe("Step 6 security controls", () => {
  it("sets hardened response headers", async () => {
    const response = await request(createApp()).get("/health").expect(200);
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["x-frame-options"]).toBe("SAMEORIGIN");
    expect(response.headers["x-powered-by"]).toBeUndefined();
  });

  it("allows configured CORS origins and rejects other origins", async () => {
    const app = createApp();
    const allowed = await request(app)
      .get("/health")
      .set("origin", "http://localhost:3000")
      .expect(200);
    expect(allowed.headers["access-control-allow-origin"]).toBe("http://localhost:3000");

    const denied = await request(app)
      .get("/health")
      .set("origin", "https://untrusted.invalid")
      .expect(403);
    const deniedBody = denied.body as ErrorBody;
    expect(deniedBody.error.code).toBe("CORS_ORIGIN_DENIED");
    expect(deniedBody.error.requestId).toEqual(expect.any(String));
  });

  it("requires a valid tenant-scoped API key when authentication is enabled", async () => {
    const apiKeys = new InMemoryApiKeyRepository();
    const key = generateApiKey();
    await apiKeys.create({
      tenantId: "tenant-a",
      keyHash: hashApiKey(key),
      label: "test",
      createdAt: new Date()
    });
    const app = createApp({
      authRequired: true,
      apiKeyRepository: apiKeys,
      documentRepository: new InMemoryDocumentRepository()
    });

    await request(app).get("/api/v1/documents").set("x-tenant-id", "tenant-a").expect(401);
    await request(app)
      .get("/api/v1/documents")
      .set("x-tenant-id", "tenant-a")
      .set("x-api-key", "invalid")
      .expect(401);
    await request(app)
      .get("/api/v1/documents")
      .set("x-tenant-id", "tenant-b")
      .set("x-api-key", key)
      .expect(401);
    await request(app)
      .get("/api/v1/documents")
      .set("x-tenant-id", "tenant-a")
      .set("x-api-key", key)
      .expect(200);
  });

  it("returns a standardized rate-limit error", async () => {
    const app = express();
    app.use(requestIdMiddleware);
    app.use(createRateLimitMiddleware({ windowMs: 60_000, limit: 1 }));
    app.get("/limited", (_request, response) => response.json({ ok: true }));
    app.use(errorHandlerMiddleware);
    await request(app).get("/limited").expect(200);
    const limited = await request(app).get("/limited").expect(429);
    const limitedBody = limited.body as ErrorBody;
    expect(limitedBody.error.code).toBe("RATE_LIMIT_EXCEEDED");
    expect(limitedBody.error.requestId).toEqual(expect.any(String));
  });

  it("aborts and responds to requests that exceed the timeout", async () => {
    const app = express();
    app.use(requestIdMiddleware);
    app.use(createRequestTimeoutMiddleware(10));
    app.get("/slow", () => new Promise(() => undefined));
    const response = await request(app).get("/slow").expect(408);
    const body = response.body as ErrorBody;
    expect(body.error.code).toBe("REQUEST_TIMEOUT");
    expect(body.error.requestId).toEqual(expect.any(String));
  });
});
