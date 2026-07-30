import express from "express";
import request from "supertest";

import { AppError } from "../src/errors/app-error.js";
import { errorHandlerMiddleware } from "../src/middleware/error-handler.js";
import { notFoundMiddleware } from "../src/middleware/not-found.js";
import { requestIdMiddleware } from "../src/middleware/request-id.js";
import { app } from "../src/app.js";

type ErrorResponse = {
  error: {
    code: string;
    message: string;
    requestId: string;
    stack?: string;
  };
};

function requestIdHeader(response: request.Response): string {
  return String(response.headers["x-request-id"]);
}

describe("error handling", () => {
  it("returns HTTP 404 for an unknown route", async () => {
    await request(app).get("/missing").expect(404);
  });

  it("uses the standard JSON error shape", async () => {
    const response = await request(app).get("/missing").expect(404);
    const body = response.body as ErrorResponse;

    expect(body.error).toMatchObject({
      code: "NOT_FOUND",
      message: "Route not found",
      requestId: requestIdHeader(response)
    });
    expect(typeof body.error.stack).toBe("string");
    expect(body).toEqual({
      error: {
        code: "NOT_FOUND",
        message: "Route not found",
        requestId: requestIdHeader(response),
        stack: body.error.stack
      }
    });
  });

  it("includes the request ID in error responses", async () => {
    const requestId = "error-trace-456";

    const response = await request(app).get("/missing").set("x-request-id", requestId).expect(404);
    const body = response.body as ErrorResponse;

    expect(body.error.requestId).toBe(requestId);
    expect(requestIdHeader(response)).toBe(requestId);
  });

  it("sanitizes unexpected internal errors", async () => {
    const testApp = express();
    testApp.use(requestIdMiddleware);
    testApp.get("/boom", () => {
      throw new Error("sensitive implementation detail");
    });
    testApp.use(notFoundMiddleware);
    testApp.use(errorHandlerMiddleware);

    const response = await request(testApp).get("/boom").expect(500);
    const body = response.body as ErrorResponse;

    expect(body).toEqual({
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "Internal server error",
        requestId: requestIdHeader(response)
      }
    });
  });

  it("returns exposed application errors consistently", async () => {
    const testApp = express();
    testApp.use(requestIdMiddleware);
    testApp.get("/bad-request", () => {
      throw new AppError({
        code: "BAD_REQUEST",
        message: "Bad request",
        statusCode: 400
      });
    });
    testApp.use(errorHandlerMiddleware);

    const response = await request(testApp).get("/bad-request").expect(400);
    const body = response.body as ErrorResponse;

    expect(body.error.code).toBe("BAD_REQUEST");
    expect(body.error.requestId).toBe(requestIdHeader(response));
  });
});
