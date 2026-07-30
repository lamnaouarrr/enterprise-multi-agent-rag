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

- Local Ollama is the default embedding and future chat-model runtime.
- No paid API, paid subscription, or paid cloud resource may be required for development or tests.
- OpenAI, Azure OpenAI, Hugging Face, and other providers are optional Step 6 adapters only.
- Do not require or request an OpenAI API key.
- Provider consumers depend on `EmbeddingProvider`, never directly on Ollama.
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
- Retrieval returns evidence only. Do not generate answers until Step 4 is explicitly requested.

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
4. Single-agent RAG using a local Ollama chat model.
5. Multi-agent LangGraph workflow using local models.
6. Security, authentication, reliability, and optional provider adapters.
7. Evaluation, deployment options, and interview presentation.

Future agents must implement only the step explicitly requested by the user. Steps 3-7 must not be implemented unless the user explicitly requests the corresponding step.
