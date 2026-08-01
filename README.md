# enterprise-multi-agent-rag

Zero-cost, interview-quality enterprise RAG backend built with Node.js, TypeScript, Express, local Ollama models, and MongoDB Atlas Free Vector Search.

## Zero-cost architecture

Local development and automated tests require no paid API, subscription, or cloud resource. Ollama runs on the developer's computer for both embeddings and chat. Embeddings use `embeddinggemma`; the grounded chat baseline uses `qwen3:1.7b`. Neither requires an API key or per-request fee.

MongoDB Atlas Free is the intended optional live persistence and Vector Search environment. Tests use deterministic fake providers and an in-memory repository, so the project compiles and passes without Ollama, Atlas, internet access, or a MongoDB URI. Live Atlas Vector Search is only verified when an Atlas connection is actually configured.

OpenAI, Azure OpenAI, Hugging Face, and other providers are optional future adapters behind the `EmbeddingProvider` and `ChatProvider` interfaces. They are not implemented or required. OpenAI becomes optional Step 6 work, never a current prerequisite.

## Roadmap

1. TypeScript API foundation: complete.
2. Document ingestion: complete.
3. Local embeddings and MongoDB vector retrieval: complete.
4. Single-agent RAG using a local Ollama chat model: complete.
5. Multi-agent LangGraph workflow using local models: complete.
6. Security, authentication, and reliability: complete.
7. Evaluation, deployment options, and interview presentation: complete.

## Architecture

- `src/app.ts` creates an injectable Express application without opening a port.
- `src/documents` owns document metadata, ingestion orchestration, and repository contracts.
- `src/ingestion` validates, parses, hashes, and deterministically chunks PDF and UTF-8 text.
- `src/embeddings` defines the provider boundary, Ollama adapter, vector validation, and explicit backfill.
- `src/retrieval` validates and serves tenant-scoped evidence retrieval without generating answers.
- `src/chat` defines the chat-provider boundary and the non-streaming Ollama adapter.
- `src/rag` owns evidence budgeting, grounding prompts, structured output, and citation validation.
- `src/conversations` persists tenant-scoped conversations and message exchanges.
- `src/evaluation` contains 20 self-generated deterministic baseline cases.
- `src/agents` contains the typed four-node LangGraph workflow and sanitized run persistence.
- `src/auth` stores tenant API-key hashes and never raw keys.
- `src/middleware` applies request IDs, authentication, Helmet, CORS, rate limiting, timeout/cancellation, and centralized errors.
- `src/db/vector-index.ts` explicitly creates or verifies the Atlas Vector Search index.
- `src/scripts` contains validated, explicit backfill, index, and retrieval commands.
- `tests` uses generated documents, a deterministic fake embedding provider, and in-memory persistence.

No embedding, model download, chat inference, or vector-index creation happens during module import or server startup.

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
ollama pull qwen3:1.7b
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
| `CHAT_PROVIDER` | `ollama` | Step 4 chat provider; only `ollama` is accepted |
| `OLLAMA_CHAT_MODEL` | `qwen3:1.7b` | Local chat model selected after the 4B model exceeded live timeout limits |
| `OLLAMA_CHAT_TIMEOUT_MS` | `120000` | Local chat request timeout |
| `OLLAMA_CHAT_MAX_RETRIES` | `1` | Transient chat retry limit |
| `RAG_DEFAULT_TOP_K` | `5` | Default RAG evidence count |
| `RAG_MAX_TOP_K` | `10` | Maximum RAG evidence count |
| `RAG_MAX_CONTEXT_CHARS` | `16000` | Evidence-context budget |
| `RAG_MAX_QUESTION_CHARS` | `4000` | Question limit |
| `RAG_TEMPERATURE` | `0.1` | Grounded generation temperature |
| `RAG_MAX_HISTORY_MESSAGES` | `10` | Conversation-history limit |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:3000` | Comma-separated explicit origins |
| `RATE_LIMIT_WINDOW_MS` | `60000` | Abuse-control window |
| `RATE_LIMIT_MAX` | `100` | Requests per client/window |
| `REQUEST_TIMEOUT_MS` | `150000` | HTTP timeout and cancellation boundary |
| `AUTH_REQUIRED` | `false` | Tenant API-key enforcement; must be `true` in production |
| `TRUST_PROXY` | `false` | Enable only behind a trusted proxy |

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

## Single-agent RAG

`POST /api/v1/chat` performs one deterministic baseline flow: validate tenant and request, retrieve evidence, enforce a character budget, call local Ollama, validate structured JSON, verify citation IDs, persist the exchange, and return a grounded answer. Retrieved text is explicitly treated as untrusted evidence rather than instructions.

```powershell
curl.exe -i -X POST "http://localhost:3000/api/v1/chat" -H "Content-Type: application/json" -H "x-tenant-id: demo-tenant" --data "{\"conversationId\":null,\"message\":\"How many annual leave days are provided?\",\"documentIds\":[],\"topK\":5}"

npm.cmd run rag:ask -- --tenant demo-tenant --question "What is the leave policy?"
npm.cmd run rag:evaluate -- --tenant demo-tenant
```

Responses include short citation excerpts, source/page-or-line metadata, vector-search scores, provider/model metadata, and request ID. They exclude embeddings, complete documents, internal prompts, and model reasoning. `conversations` and `messages` are separate tenant-indexed MongoDB collections; only user messages, final answers, citations, and operational metadata are stored.

The evaluation command runs 20 self-generated cases: 8 direct, 4 cross-document, 4 partial, and 4 unanswerable. It reports deterministic retrieval hit rate, citation validity, insufficient-evidence accuracy, basic groundedness checks, latency, and retrieval count. These metrics do not replace subjective answer review.

## Multi-agent workflow

`POST /api/v1/agent-runs` executes a typed LangGraph state machine:

1. Supervisor creates a retrieval plan.
2. Retrieval specialist performs server-controlled tenant/document-scoped search.
3. Writer produces an evidence-only structured answer.
4. Reviewer approves, terminates insufficient, or requests one retrieval retry.

Every agent output is Zod-validated. The graph caps retrieval at two attempts and uses a recursion limit. `agent_runs` stores only node name, attempt, status, duration, and timestamp; prompts, evidence, answers, reasoning, and vectors are excluded.

```powershell
npm.cmd run agents:run -- --tenant demo-tenant --question "What is the leave policy?"
```

## Authentication and reliability

Production configuration requires `AUTH_REQUIRED=true`. Generate a tenant key once, store the returned value securely, and send it as `x-api-key` alongside `x-tenant-id`:

```powershell
npm.cmd run auth:create-key -- --tenant demo-tenant --label local-demo
```

Only a SHA-256 hash is stored in `tenant_api_keys`. Keys cannot cross tenant boundaries. Health/readiness remain unauthenticated for operations. Helmet headers, explicit CORS origins, IP rate limiting, bounded JSON/uploads, request timeout/cancellation, safe provider retries, redacted structured logs, and centralized errors protect the edge.

## Evaluation and presentation

```powershell
npm.cmd run rag:evaluation:seed -- --tenant evaluation-demo
npm.cmd run vector:index
npm.cmd run rag:evaluate -- --tenant evaluation-demo
```

The seed command idempotently ingests two self-generated documents and embeds their chunks. Evaluation adds prompt/completion token averages to retrieval, citation, refusal, groundedness, latency, and retrieval-count metrics. It uses no paid judge.

- [Architecture](docs/architecture.md)
- [API examples](docs/api-examples.md)
- [Zero-cost deployment](docs/deployment.md)
- [Three-minute demo](docs/three-minute-demo.md)

## Development and testing

```powershell
npm run dev
npm run typecheck
npm run lint
npm test
npm run build
npm start
```

The default suite mocks both Ollama adapters and uses fake providers/repositories. Vitest explicitly clears `MONGODB_URI`, so it needs no external service, API key, internet access, or paid resource even when a local `.env` exists.

## Live verification

Steps 3-6 were live-verified on 2026-08-01 with local Ollama, `embeddinggemma` vectors of 768 dimensions, a real Atlas M0 Free cluster, an active cosine Vector Search index, and `qwen3:1.7b`. Upload, backfill idempotency, semantic retrieval, grounded citation, unsupported-question refusal, four-agent execution, trace persistence, tenant API-key isolation, and cleanup all passed. The initially preferred `qwen3:4b` exceeded 180 seconds for a tiny request on this machine, so the smaller model is the documented default.

To repeat the smoke test:

1. Install Ollama and pull `embeddinggemma` plus `qwen3:1.7b`.
2. Create an Atlas Free cluster, database user, and network access rule.
3. Create a local ignored `.env` with MongoDB settings and the safe Ollama defaults.
4. Upload only self-generated content under a temporary tenant.
5. Run explicit embedding backfill.
6. Run explicit vector-index setup and wait for the Atlas index to become ready.
7. Query through the retrieval API and run `rag:ask`.
8. Verify a supported answer with citations and an unsupported-question refusal.
9. Delete temporary documents, chunks, conversations, and messages.

Fake tests prove application behavior, not live Atlas Vector Search availability.

## Current limitations

- No OCR for scanned PDFs.
- No browser frontend.
- Authentication uses project-managed tenant API keys, not enterprise SSO/OIDC.
- Docker artifacts are provided but were not built locally because Docker was unavailable.
- Deterministic evaluation metrics do not replace human answer-quality review.
- No OpenAI integration or requirement.
- Live retrieval requires an Atlas Free deployment whose Vector Search features are available.

## Security

Never commit `.env`, credentials, private documents, raw uploads, exported vectors, or logs. Ollama keeps embedding and chat work local. Logs exclude vectors, full chunks, prompts, history, and raw model responses. Retrieval and conversations always require server-controlled tenant scope. Retrieved document instructions cannot override the grounding system prompt.

## Project status

The seven-step roadmap is complete. Future work should focus on optional SSO/OIDC, OCR, a browser client, broader evaluation corpora, and additional provider adapters only when explicitly requested and without changing the zero-cost default.
