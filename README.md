# enterprise-multi-agent-rag

Enterprise multi-agent RAG assistant built with TypeScript, Node.js, OpenAI, LangGraph, LangChain, and MongoDB Atlas Vector Search.

## Project purpose

This repository is being built as an interview-quality enterprise Retrieval-Augmented Generation application. The final product will let users upload enterprise documents, ingest and embed document contents, retrieve relevant evidence, and answer questions through a controlled multi-agent workflow.

Step 1 is intentionally limited to the TypeScript API foundation. It does not include OpenAI calls, LangChain, LangGraph, document parsing, embeddings, vector search, RAG generation, or agents yet.

## Architecture summary

- `src/app.ts` creates the Express application without opening a network port so integration tests can import it directly.
- `src/server.ts` owns network startup and graceful shutdown.
- `src/config` validates environment variables and configures structured JSON logging.
- `src/db` owns MongoDB connection lifecycle and readiness state.
- `src/middleware` owns request IDs, not-found handling, and centralized error responses.
- `src/routes` owns HTTP route definitions.
- `tests` contains Vitest and Supertest integration tests that do not require a real MongoDB deployment.

## Roadmap

1. TypeScript API foundation.
2. Document ingestion.
3. Embeddings and retrieval.
4. Single-agent RAG baseline.
5. Multi-agent LangGraph workflow.
6. Security and reliability.
7. Evaluation, deployment, and presentation.

## Current implementation status

Completed: Step 1 foundation.

Not yet implemented: document upload, ingestion, embeddings, MongoDB Atlas Vector Search, OpenAI calls, LangChain, LangGraph, conversations, RAG generation, and multi-agent orchestration.

## Prerequisites

- Node.js 24 LTS.
- npm.
- MongoDB Atlas connection details for readiness in configured environments.

## Installation

```powershell
npm install
```

## Environment configuration

Copy `.env.example` values into your local environment manager or a local `.env` file if needed. Never commit real secrets.

Required and supported variables:

- `NODE_ENV`: `development`, `test`, or `production`.
- `PORT`: HTTP port, default `3000`.
- `LOG_LEVEL`: Pino log level.
- `MONGODB_URI`: optional for local scaffolding and tests; required in production.
- `MONGODB_DB_NAME`: MongoDB database name.

## Development commands

```powershell
npm run dev
npm run typecheck
npm run lint
npm test
npm run build
npm start
```

`npm start` runs compiled output from `dist/server.js`.

## Available endpoints

### `GET /health`

Returns HTTP 200 when the Node.js process and Express application are alive.

### `GET /ready`

Returns HTTP 200 only when required dependencies are ready. During Step 1, if `MONGODB_URI` is not configured, readiness safely returns HTTP 503 with:

```json
{
  "status": "not_ready",
  "checks": {
    "mongodb": "not_configured"
  }
}
```

## Health versus readiness

Health answers whether the process can serve basic HTTP traffic. Readiness answers whether dependencies required for real application work are available. A service can be healthy while not ready.

## Security

Secrets must never be committed. Keep real API keys, database credentials, deployment URLs, and connection strings out of tracked files. `.env` files, logs, build output, coverage output, temporary files, and uploads are ignored by Git.

## Repository path

Development for this step was performed in:

```text
C:\Users\ayoub\Desktop\ai-dev-project\enterprise-multi-agent-rag
```

## Testing

```powershell
npm test
```

The test suite covers health, readiness without MongoDB, request IDs, not-found behavior, and centralized error responses. Tests import the Express app without starting a real network listener and do not require a MongoDB service.

## Next step

Step 2 is document ingestion: multipart upload, file validation, checksum-based duplicate detection, text extraction, page-preserving chunking, persistence, statuses, listing, status, and deletion endpoints.
