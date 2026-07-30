# enterprise-multi-agent-rag

Zero-cost, interview-quality enterprise retrieval backend built with Node.js, TypeScript, Express, local Ollama models, and optional MongoDB Atlas Free Vector Search.

## Zero-cost architecture

Local development and automated tests require no paid API, subscription, or cloud resource. Ollama runs on the developer's computer and is the default embedding provider. It receives document chunks through `http://localhost:11434/api/embed`, uses `embeddinggemma` by default, needs no API key, and has no per-request charge.

MongoDB Atlas Free is the intended optional live persistence and Vector Search environment. Tests use deterministic fake providers and an in-memory repository, so the project compiles and passes without Ollama, Atlas, internet access, or a MongoDB URI. Live Atlas Vector Search is only verified when an Atlas connection is actually configured.

OpenAI, Azure OpenAI, Hugging Face, and other local models are optional future adapters behind the `EmbeddingProvider` interface. They are not implemented or required in Step 3. OpenAI becomes optional Step 6 work, never a current prerequisite.

## Roadmap

1. TypeScript API foundation: complete.
2. Document ingestion: complete.
3. Local embeddings and MongoDB vector retrieval: complete.
4. Single-agent RAG using a local Ollama chat model.
5. Multi-agent LangGraph workflow using local models.
6. Security, authentication, reliability, and optional provider adapters.
7. Evaluation, deployment options, and interview presentation.

## Architecture

- `src/app.ts` creates an injectable Express application without opening a port.
- `src/documents` owns document metadata, ingestion orchestration, and repository contracts.
- `src/ingestion` validates, parses, hashes, and deterministically chunks PDF and UTF-8 text.
- `src/embeddings` defines the provider boundary, Ollama adapter, vector validation, and explicit backfill.
- `src/retrieval` validates and serves tenant-scoped evidence retrieval without generating answers.
- `src/db/vector-index.ts` explicitly creates or verifies the Atlas Vector Search index.
- `src/scripts` contains validated, explicit backfill, index, and retrieval commands.
- `tests` uses generated documents, a deterministic fake embedding provider, and in-memory persistence.

No embedding, model download, or vector-index creation happens during module import or server startup.

## Installation

Prerequisites:

- Windows 10 or 11.
- Node.js 24 LTS with npm.
- Git.
- Ollama installed locally for live embeddings.
- Optional MongoDB Atlas Free cluster for live persistence and Vector Search.

```powershell
npm ci
ollama pull embeddinggemma
```

Ollama is system software, not an npm dependency. No OpenAI API key is needed. See [INSTALLATION_REQUIREMENTS.txt](INSTALLATION_REQUIREMENTS.txt) for the complete reproducible setup.

## Environment

Copy `.env.example` to a local ignored `.env` only when live services are needed. Never commit it.

| Variable | Default | Purpose |
| --- | --- | --- |
| `NODE_ENV` | `development` | Runtime environment |
| `PORT` | `3000` | HTTP listener |
| `LOG_LEVEL` | `info` | Structured logging level |
| `MONGODB_URI` | empty | Optional Atlas connection |
| `MONGODB_DB_NAME` | `enterprise_multi_agent_rag` | Database name |
| `MAX_UPLOAD_SIZE_MB` | `10` | In-memory upload limit |
| `CHUNK_SIZE_CHARS` | `1800` | Deterministic chunk target |
| `CHUNK_OVERLAP_CHARS` | `250` | Character overlap |
| `EMBEDDING_PROVIDER` | `ollama` | Step 3 provider; only `ollama` is accepted |
| `OLLAMA_BASE_URL` | `http://localhost:11434` | Local Ollama API |
| `OLLAMA_EMBEDDING_MODEL` | `embeddinggemma` | Local embedding model |
| `OLLAMA_REQUEST_TIMEOUT_MS` | `60000` | Request timeout |
| `EMBEDDING_BATCH_SIZE` | `20` | Backfill batch size |
| `EMBEDDING_MAX_RETRIES` | `2` | Transient retry limit |
| `RETRIEVAL_TOP_K` | `5` | Default result count |
| `RETRIEVAL_MAX_TOP_K` | `20` | Maximum result count |
| `MONGODB_VECTOR_INDEX` | `chunks_vector_index` | Explicit search index name |

## Document ingestion

`POST /api/v1/documents` accepts one in-memory `.pdf` or strict UTF-8 `.txt` file. SHA-256 duplicate detection is tenant-scoped. PDF chunks preserve pages; text chunks preserve lines. Raw files are not written to disk.

Document endpoints require `x-tenant-id`:

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/v1/documents` | Upload and ingest |
| `GET` | `/api/v1/documents` | List tenant metadata |
| `GET` | `/api/v1/documents/:documentId` | Read status and metadata |
| `DELETE` | `/api/v1/documents/:documentId` | Delete document and chunks |

## Explicit embedding backfill

Existing Step 2 chunks remain valid without embeddings. Backfill is idempotent by provider, model, dimensions metadata, and embedding version. Compatible chunks are skipped unless `--force` is supplied. `--dry-run` scans without calling Ollama or writing data.

```powershell
npm run embeddings:backfill -- --tenant demo-tenant
npm run embeddings:backfill -- --tenant demo-tenant --document <document-id> --batch-size 10
npm run embeddings:backfill -- --tenant demo-tenant --dry-run
npm run embeddings:backfill -- --tenant demo-tenant --force
```

Stored metadata includes provider, model, dimensions, embedding version, and timestamp. Vectors and complete chunk text are never logged.

## Explicit vector index

Atlas Vector Search setup is explicit and requires a configured Atlas-compatible deployment. Dimensions come from a tiny verified Ollama embedding or from a validated `--dimensions` argument. Existing compatible indexes are preserved; incompatible indexes cause a safe failure and are never deleted or replaced automatically.

```powershell
npm run vector:index
npm run vector:index -- --dimensions <verified-dimensions>
```

The `chunks` index uses cosine similarity on `embedding` and filter fields `tenantId` and `documentId`.

## Evidence retrieval

`POST /api/v1/retrieval/search` embeds a bounded query locally, performs tenant-scoped Atlas `$vectorSearch`, optionally filters document IDs, and returns evidence chunks with scores and source metadata. It never returns vectors and does not generate an answer.

```powershell
curl.exe -i -X POST "http://localhost:3000/api/v1/retrieval/search" -H "Content-Type: application/json" -H "x-tenant-id: demo-tenant" --data "{\"query\":\"What is the annual leave policy?\",\"topK\":5,\"documentIds\":[]}"

npm run retrieval:query -- --tenant demo-tenant --query "annual leave policy"
npm run retrieval:query -- --tenant demo-tenant --query "annual leave policy" --top-k 3 --document <document-id>
```

The tenant header scopes data but is not authentication. Authentication and authorization remain Step 6 work.

## Development and testing

```powershell
npm run dev
npm run typecheck
npm run lint
npm test
npm run build
npm start
```

The default suite mocks Ollama HTTP behavior and uses fake providers/repositories. It needs no external service, API key, internet access, or paid resource.

## Optional live smoke test

1. Install Ollama and run `ollama pull embeddinggemma`.
2. Create an Atlas Free cluster, database user, and network access rule.
3. Create a local ignored `.env` with MongoDB settings and the safe Ollama defaults.
4. Upload only self-generated content under a temporary tenant.
5. Run explicit embedding backfill.
6. Run explicit vector-index setup and wait for the Atlas index to become ready.
7. Query through the retrieval API or CLI.
8. Delete the temporary document and confirm its chunks are removed.

Fake tests prove application behavior, not live Atlas Vector Search availability.

## Current limitations

- No OCR for scanned PDFs.
- No answer generation or RAG chat.
- No local chat model integration yet.
- No LangChain or LangGraph workflow yet.
- No authentication yet.
- No OpenAI integration or requirement.
- Live retrieval requires an Atlas Free deployment whose Vector Search features are available.

## Security

Never commit `.env`, credentials, private documents, raw uploads, exported vectors, or logs. Ollama keeps embedding work local. Logs exclude complete vectors and full chunk text. Retrieval always requires server-controlled tenant scope.

## Next step

Step 4 is single-agent RAG using a local Ollama chat model over the evidence returned by Step 3.
