# Three-Minute Demo

## 0:00-0:30 - Architecture

Show `docs/architecture.md`. Explain that Ollama handles embeddings and chat locally, Atlas M0 provides live persistence and Vector Search, and tests replace both with deterministic fakes.

## 0:30-1:10 - Ingest And Retrieve

1. Upload the self-generated workplace policy under a demo tenant.
2. Run explicit embedding backfill.
3. Show `vector:index` returning `compatible`.
4. Query annual leave through `/api/v1/retrieval/search` and point out score/source metadata with no vector in the response.

## 1:10-2:05 - Grounded Answers

1. Ask the annual-leave question through `/api/v1/chat`.
2. Show the verified `E1` citation and short excerpt.
3. Ask an unsupported salary or home-address question and show `insufficientEvidence: true` with no citations.

## 2:05-2:40 - Multi-Agent Control

Call `/api/v1/agent-runs`. Show the sanitized trace order: supervisor, retrieval, writer, reviewer. Explain that the reviewer may request one retrieval retry and that both a state counter and recursion limit prevent infinite loops.

## 2:40-3:00 - Reliability And Evaluation

Show the passing test count, tenant API-key rejection for a mismatched tenant, and the deterministic evaluation metrics. Close with the limitations: no OCR, no paid-provider adapter, no browser UI, and workstation-bound Ollama availability.
