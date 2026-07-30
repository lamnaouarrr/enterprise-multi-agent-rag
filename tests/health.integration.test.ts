import request from "supertest";

import { app } from "../src/app.js";

type HealthResponse = {
  status: string;
  service: string;
  timestamp: string;
  requestId: string;
};

type ReadyResponse = {
  status: string;
  checks: {
    mongodb: string;
  };
  requestId: string;
};

function requestIdHeader(response: request.Response): string {
  return String(response.headers["x-request-id"]);
}

describe("health and readiness endpoints", () => {
  it("returns HTTP 200 from /health", async () => {
    await request(app).get("/health").expect(200);
  });

  it("returns the expected service name from /health", async () => {
    const response = await request(app).get("/health").expect(200);
    const body = response.body as HealthResponse;

    expect(body.service).toBe("enterprise-multi-agent-rag");
  });

  it("returns an ISO-8601 timestamp from /health", async () => {
    const response = await request(app).get("/health").expect(200);
    const body = response.body as HealthResponse;

    expect(body.timestamp).toEqual(expect.any(String));
    expect(Number.isNaN(Date.parse(body.timestamp))).toBe(false);
    expect(body.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("includes x-request-id on responses", async () => {
    const response = await request(app).get("/health").expect(200);

    expect(requestIdHeader(response)).toEqual(expect.any(String));
  });

  it("preserves a valid supplied request ID", async () => {
    const requestId = "interview-trace-123";

    const response = await request(app).get("/health").set("x-request-id", requestId).expect(200);
    const body = response.body as HealthResponse;

    expect(requestIdHeader(response)).toBe(requestId);
    expect(body.requestId).toBe(requestId);
  });

  it("generates a request ID when none is supplied", async () => {
    const response = await request(app).get("/health").expect(200);
    const body = response.body as HealthResponse;

    expect(requestIdHeader(response)).toEqual(expect.any(String));
    expect(body.requestId).toBe(requestIdHeader(response));
  });

  it("replaces an invalid supplied request ID", async () => {
    const response = await request(app)
      .get("/health")
      .set("x-request-id", "invalid request id with spaces")
      .expect(200);
    const body = response.body as HealthResponse;

    expect(requestIdHeader(response)).not.toBe("invalid request id with spaces");
    expect(body.requestId).toBe(requestIdHeader(response));
  });

  it("returns HTTP 503 from /ready when MongoDB is not configured", async () => {
    await request(app).get("/ready").expect(503);
  });

  it("returns the expected machine-readable readiness reason", async () => {
    const response = await request(app).get("/ready").expect(503);
    const body = response.body as ReadyResponse;

    expect(body).toMatchObject({
      status: "not_ready",
      checks: {
        mongodb: "not_configured"
      }
    });
  });
});
