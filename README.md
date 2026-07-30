# enterprise-multi-agent-rag

Enterprise multi-agent RAG assistant built with TypeScript, Node.js, OpenAI, LangGraph, LangChain, and MongoDB Atlas Vector Search.

## Project purpose

This interview-quality backend will ingest enterprise documents, retrieve evidence, and answer questions through a controlled multi-agent workflow. Steps 1 and 2 are complete: the current application provides the TypeScript API foundation and document ingestion. OpenAI, embeddings, vector search, RAG generation, LangChain, LangGraph, and agents are intentionally not implemented yet.

Detailed software, package, environment, MongoDB, and clean-install requirements are in [INSTALLATION_REQUIREMENTS.txt](INSTALLATION_REQUIREMENTS.txt).

## Architecture

- `src/app.ts` creates an Express application without opening a port and accepts injected test dependencies.
- `src/server.ts` owns startup, index initialization, and graceful shutdown.
- `src/config` validates environment variables and configures redacted JSON logging.
- `src/db` owns the MongoDB lifecycle and idempotent collection indexes.
- `src/documents` contains schemas, controllers, services, the repository contract, and MongoDB persistence.
- `src/ingestion` contains file validation, SHA-256 hashing, parsers, and deterministic chunking.
- `src/middleware` handles request IDs, tenant scope, in-memory multipart uploads, and errors.
- `tests` uses Vitest, Supertest, generated PDF fixtures, and an in-memory document repository.

## Roadmap

1. TypeScript API foundation: complete.
2. Document ingestion: complete.
3. Embeddings and vector retrieval.
4. Single-agent RAG baseline.
5. Multi-agent LangGraph workflow.
6. Security and reliability.
7. Evaluation, deployment, and interview presentation.

## Supported ingestion

- One `.pdf` (`application/pdf`) or UTF-8 `.txt` (`text/plain`) file per request.
- In-memory processing only; uploaded raw files are never written to local storage.
- Default upload limit: 10 MB.
- PDF signature checks and page-preserving extraction.
- Strict UTF-8 decoding and line metadata for text files.
- Deterministic character chunks, default size 1,800 with 250-character overlap.
- SHA-256 duplicate detection scoped by tenant.
- Separate MongoDB `documents` and `chunks` collections.

Image-only scanned PDFs have no extractable text and are rejected. OCR is a future enhancement. Step 2 does not generate embeddings or create a vector-search index.

## Prerequisites and installation

- Node.js 24 LTS and its bundled npm.
- Git.
- MongoDB Atlas for live document persistence.

```powershell
npm ci
```

Development used the existing repository at:

```text
C:\Users\ayoub\Desktop\ai-dev-project\enterprise-multi-agent-rag
```

## Environment

Use `.env.example` as a safe template. A local `.env` may be created for development but must never be committed.

| Variable | Default | Purpose |
| --- | --- | --- |
| `NODE_ENV` | `development` | `development`, `test`, or `production` |
| `PORT` | `3000` | HTTP listener port |
| `LOG_LEVEL` | `info` | Pino log level |
| `MONGODB_URI` | empty | Atlas URI; required in production and for document API persistence |
| `MONGODB_DB_NAME` | `enterprise_multi_agent_rag` | Database name |
| `MAX_UPLOAD_SIZE_MB` | `10` | In-memory upload limit, 1-100 MB |
| `CHUNK_SIZE_CHARS` | `1800` | Maximum character target per chunk |
| `CHUNK_OVERLAP_CHARS` | `250` | Character overlap; must be smaller than chunk size |

At startup, a configured MongoDB connection is established and the required indexes are created idempotently. Atlas deployments support the transactions used to keep document/chunk completion and deletion consistent.

## API

`GET /health` reports process health. `GET /ready` reports dependency readiness and returns HTTP 503 with `mongodb: "not_configured"` or `"disconnected"` when Atlas cannot serve document operations.

Every document endpoint requires `x-tenant-id`. This scopes data but is not authentication; authentication and authorization belong to Step 6.

| Method | Path | Result |
| --- | --- | --- |
| `POST` | `/api/v1/documents` | Upload field `file`; HTTP 201 when ready |
| `GET` | `/api/v1/documents?page=1&limit=20&status=ready` | Tenant-scoped metadata list |
| `GET` | `/api/v1/documents/:documentId` | Tenant-scoped status and metadata |
| `DELETE` | `/api/v1/documents/:documentId` | Delete document and chunks; HTTP 204 |

```powershell
curl.exe -i -X POST "http://localhost:3000/api/v1/documents" -H "x-tenant-id: demo-tenant" -F "file=@C:\path\employee-handbook.pdf;type=application/pdf"
curl.exe -i "http://localhost:3000/api/v1/documents?page=1&limit=20" -H "x-tenant-id: demo-tenant"
curl.exe -i "http://localhost:3000/api/v1/documents/<document-id>" -H "x-tenant-id: demo-tenant"
curl.exe -i -X DELETE "http://localhost:3000/api/v1/documents/<document-id>" -H "x-tenant-id: demo-tenant"
```

## Data and lifecycle

The `documents` collection stores metadata, checksum, processing status, counts, and sanitized failure information. The `chunks` collection stores chunk text, order, page or line metadata, source metadata, and character ranges. API metadata responses never include chunk text.

Ingestion validates tenant and upload metadata, checks file content, hashes the original bytes, checks same-tenant duplicates, inserts a `processing` document, parses and chunks it, inserts chunks transactionally, and marks the document `ready`. Controlled failures mark the document `failed` and remove partial chunks. Deletion removes chunks and the owning document in one transaction.

Required indexes:

- `documents`: unique `{ tenantId: 1, checksumSha256: 1 }`
- `documents`: `{ tenantId: 1, createdAt: -1 }`
- `documents`: `{ tenantId: 1, status: 1, createdAt: -1 }`
- `chunks`: unique `{ documentId: 1, chunkIndex: 1 }`
- `chunks`: `{ tenantId: 1, documentId: 1 }`

## Development and testing

```powershell
npm run dev
npm run typecheck
npm run lint
npm test
npm run build
npm start
```

The default test suite requires no MongoDB URI, network access, OpenAI, LangChain, or LangGraph. It generates its own PDFs and uses an injected in-memory repository. For an optional Atlas smoke test, configure `MONGODB_URI` and `MONGODB_DB_NAME` locally, start the application, confirm `/ready`, then use the `curl.exe` examples above.

## Security

Never commit `.env`, MongoDB credentials, raw uploads, or private documents. Uploaded files are untrusted. The application checks extension, MIME type, PDF signatures, UTF-8 validity, binary characteristics, file count, and size. Raw buffers and full extracted text are not written to normal logs. The tenant header is only a scoping mechanism until Step 6 adds real authorization.

## Next step

Step 3 is embeddings and vector retrieval: OpenAI embedding generation, batching, MongoDB Atlas Vector Search, metadata filtering, retrieval deduplication, source metadata, and a retrieval test command.
