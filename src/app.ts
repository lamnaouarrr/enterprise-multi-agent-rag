import express from "express";

import { httpLogger } from "./config/logger.js";
import { errorHandlerMiddleware } from "./middleware/error-handler.js";
import { notFoundMiddleware } from "./middleware/not-found.js";
import { requestIdMiddleware } from "./middleware/request-id.js";
import { healthRouter } from "./routes/health.routes.js";

export const app = express();

app.disable("x-powered-by");

app.use(express.json({ limit: "1mb" }));
app.use(requestIdMiddleware);
app.use(httpLogger);

app.use(healthRouter);

app.use(notFoundMiddleware);
app.use(errorHandlerMiddleware);
