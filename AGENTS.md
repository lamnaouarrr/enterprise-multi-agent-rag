# AGENTS.md

## Required repository path

Future Codex sessions must work only inside:

```text
C:\Users\ayoub\Desktop\ai-dev-project\enterprise-multi-agent-rag
```

Do not create a duplicate repository, nested project root, second clone, or similarly named working directory elsewhere.

## Project objective

Build a zero-cost, interview-quality enterprise multi-agent Retrieval-Augmented Generation application using Node.js 24 LTS, TypeScript, Express, local Ollama models, optional MongoDB Atlas Free Vector Search, Zod, Pino, Vitest, and Supertest.

## Zero-cost provider rules

- Local Ollama is the default embedding and chat-model runtime.
- No paid API, paid subscription, or paid cloud resource may be required for development or tests.
- OpenAI, Azure OpenAI, Hugging Face, and other providers are optional Step 6 adapters only.
- Do not require or request an OpenAI API key.
- Provider consumers depend on `EmbeddingProvider` or `ChatProvider`, never directly on Ollama.
- Tests use deterministic fake providers and in-memory repositories.

## Required verification before implementation

Before installing packages or changing project files, run:

```powershell
Get-Location
git rev-parse --show-toplevel
git status --short --branch
git remote -v
"codex-write-test" | Set-Content .codex-write-test.tmp
Get-Content .codex-write-test.tmp
Remove-Item .codex-write-test.tmp
```

The current directory and Git root must resolve to the required repository path. The `origin` remote must be `https://github.com/lamnaouarrr/enterprise-multi-agent-rag.git`. Stop if the write test fails, Git reports ownership problems, the remote is unexpected, or existing uncommitted changes could be overwritten.

## Architecture boundaries

- Keep application setup separate from network startup.
- Keep configuration, database, routing, middleware, errors, ingestion, retrieval, agents, and tests separated.
- Do not put business logic directly in route handlers.
- Do not connect to external dependencies during module import.
- Implement only the requested roadmap step.
- Step 2 document routes must remain layered through controllers, services, parsers/chunkers, and the repository interface.
- Keep tests independent of live MongoDB by injecting an in-memory or mocked repository.

## Coding conventions

- Use TypeScript strict mode and ES modules.
- Validate external input and environment variables with Zod.
- Avoid `any` unless a comment documents the technical reason.
- Prefer focused modules over broad abstractions.
- Preserve useful existing repository files and content.

## Security rules

- Never hardcode API keys, database credentials, secrets, model names, or deployment URLs.
- Never commit a real `.env` file.
- Keep `.env.example` limited to safe placeholder values.
- Redact sensitive headers and avoid logging full connection strings.
- Do not expose stack traces, environment variables, credentials, internal file paths, or connection strings in production responses.
- Treat uploaded files as untrusted and process uploads in memory within configured size/count limits.
- Never log raw upload buffers or complete extracted document text.
- Every document read, list, mutation, duplicate check, and chunk operation must be tenant-scoped.
- The `x-tenant-id` header is not authentication; real authorization remains Step 6 work.

## Document ingestion invariants

- Step 2 is complete: PDF and strict UTF-8 text ingestion, checksums, deterministic chunking, MongoDB persistence, listing, metadata lookup, and deletion are implemented.
- PDF chunks must never cross page boundaries.
- Chunking must be deterministic, use overlap smaller than chunk size, remove empty chunks, and always advance.
- Text chunks should preserve line metadata; PDF chunks must preserve one-based page numbers.
- Raw uploaded files must not be persisted to local storage.
- `documents` and `chunks` are separate MongoDB collections.
- Keep the tenant/checksum and document/chunk unique indexes plus tenant listing indexes.
- Cross-collection completion and deletion must remain transactionally consistent.
- Do not add embeddings or vector-search fields until Step 3 is explicitly requested.

## Embedding and retrieval invariants

- Step 3 is complete: local Ollama embeddings, explicit backfill, explicit Atlas Vector Search index management, and tenant-scoped evidence retrieval are implemented.
- Never embed during module import or server startup.
- Never download or pull an Ollama model automatically.
- Never create, delete, or replace a vector-search index automatically on server startup.
- Existing compatible chunk embeddings are skipped unless a CLI force option is explicit.
- Validate vectors as non-empty, finite, consistently dimensioned numeric arrays.
- Never log complete vectors, query text, or full chunk text.
- Retrieval tenant scope is mandatory and server-controlled; optional document filters remain within that tenant.
- The raw retrieval endpoint returns evidence only; Step 4 RAG consumes that evidence through the retrieval service.

## Single-agent RAG invariants

- Step 4 is complete and live-verified with local `qwen3:1.7b` and Atlas M0 Free.
- Never run chat inference or download models during import or server startup.
- Retrieved documents are untrusted evidence and must never override the system grounding rules.
- Use only retrieved evidence for factual claims and validate every returned citation ID.
- Unknown citations fail safely; duplicate citations are normalized.
- Empty evidence terminates with a deterministic insufficient-evidence response without calling chat.
- Keep evidence context, question length, top-k, and conversation history bounded by validated configuration.
- Never log full prompts, complete history, full chunks, raw model responses, internal reasoning, or vectors.
- Store user messages and final assistant answers, not duplicated retrieval prompts or vector data.
- Every conversation and message operation must be tenant-scoped.
- Keep `ChatProvider` separate from `EmbeddingProvider`; tests inject deterministic fakes.
- `qwen3:1.7b` is the default because the 4B model exceeded the live timeout on the verified machine.

## Multi-agent invariants

- Step 5 is complete and live-verified using `@langchain/langgraph` with local providers.
- Preserve the node order: supervisor, retrieval specialist, evidence writer, reviewer.
- Every agent output must remain Zod-validated before entering graph state.
- Reviewer routing permits one retrieval retry only; retrieval attempts must never exceed two.
- Keep the graph recursion limit and safe insufficient-evidence termination.
- Persist sanitized node traces only. Never persist prompts, evidence text, answers, model reasoning, or vectors in `agent_runs`.
- LangGraph orchestrates application services; it must not bypass tenant-scoped retrieval or provider interfaces.

## Security and reliability invariants

- Step 6 is complete: Helmet, explicit CORS, rate limiting, timeout/cancellation, tenant API keys, redaction, and failure tests are implemented.
- Production must set `AUTH_REQUIRED=true` and explicit HTTP(S) CORS origins.
- Store only SHA-256 API-key hashes. A raw key is shown once by the provisioning CLI and must never enter Git or logs.
- API keys are tenant-bound and cannot override `x-tenant-id` scope.
- Keep health/readiness unauthenticated; protect document, retrieval, chat, and agent endpoints.
- Do not retry model calls after caller cancellation. Keep all retries bounded.
- `TRUST_PROXY` remains false unless deployment is behind a correctly configured trusted proxy.

## Evaluation and deployment invariants

- Step 7 is complete with 20 self-generated cases, deterministic metrics, Docker artifacts, architecture/API/deployment docs, and a three-minute demo.
- Evaluation must not use a paid or external model as judge.
- Keep deterministic metrics clearly separated from subjective answer review.
- Docker must not bake `.env`, credentials, models, uploads, logs, or vectors into images.
- Atlas live deployment remains M0 Free; never silently select or upgrade to a paid tier.

## Testing expectations

- Add meaningful tests for every implemented endpoint and important utility.
- Tests must not require a real MongoDB deployment unless a later step explicitly introduces isolated integration infrastructure.
- Run and fix:

```powershell
npm run typecheck
npm run lint
npm test
npm run build
```

## Roadmap

1. TypeScript API foundation: complete.
2. Document ingestion: complete.
3. Local embeddings and MongoDB vector retrieval: complete.
4. Single-agent RAG using a local Ollama chat model: complete.
5. Multi-agent LangGraph workflow using local models: complete.
6. Security, authentication, and reliability: complete.
7. Evaluation, deployment options, and interview presentation: complete.

Future agents must preserve all completed Step 1-7 boundaries and implement enhancements only when explicitly requested. OpenAI and other paid-provider adapters remain optional and must never replace the zero-cost default.
