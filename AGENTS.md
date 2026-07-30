# AGENTS.md

## Required repository path

Future Codex sessions must work only inside:

```text
C:\Users\ayoub\Desktop\ai-dev-project\enterprise-multi-agent-rag
```

Do not create a duplicate repository, nested project root, second clone, or similarly named working directory elsewhere.

## Project objective

Build an interview-quality enterprise multi-agent Retrieval-Augmented Generation application using Node.js 24 LTS, TypeScript, Express, OpenAI API, LangChain JS, LangGraph JS, MongoDB Atlas, MongoDB Atlas Vector Search, Zod, Pino, Vitest, Supertest, and Docker.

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

1. TypeScript API foundation.
2. Document ingestion.
3. Embeddings and retrieval.
4. Single-agent RAG baseline.
5. Multi-agent LangGraph workflow.
6. Security and reliability.
7. Evaluation, deployment, and presentation.

Future agents must implement only the step explicitly requested by the user. Steps 3-7 must not be implemented unless the user explicitly requests the corresponding step.
