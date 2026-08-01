# Architecture

```mermaid
flowchart LR
    Client["API client"] --> Edge["Express edge controls\nrequest ID, Helmet, CORS, rate limit, auth"]
    Edge --> Documents["Document ingestion"]
    Edge --> Retrieval["Evidence retrieval"]
    Edge --> RAG["Single-agent RAG"]
    Edge --> Graph["LangGraph workflow"]
    Documents --> Mongo["MongoDB Atlas M0 Free"]
    Retrieval --> Embed["Local Ollama\nembeddinggemma"]
    Retrieval --> Mongo
    RAG --> Retrieval
    RAG --> Chat["Local Ollama\nqwen3:1.7b"]
    Graph --> Supervisor["Supervisor"]
    Supervisor --> Specialist["Retrieval specialist"]
    Specialist --> Writer["Evidence writer"]
    Writer --> Reviewer["Reviewer"]
    Reviewer -->|"maximum one retry"| Specialist
    Reviewer -->|"approved or insufficient"| Persist["Conversations, messages, agent runs"]
    Chat --> RAG
    Chat --> Supervisor
    Chat --> Writer
    Chat --> Reviewer
    Persist --> Mongo
```

## Boundaries

- Express application construction is separate from network startup.
- `EmbeddingProvider` and `ChatProvider` isolate local model adapters from application services.
- Routes and controllers validate transport data; services own workflows; repositories own persistence.
- Tenant scope is supplied by validated server middleware, never by model output.
- Raw uploads remain in memory and are discarded after ingestion.
- Vectors stay in the `chunks` collection and never enter API responses or logs.
- Retrieved text is untrusted evidence. System rules explicitly reject document-borne instructions.
- LangGraph state is bounded and ephemeral. Persisted traces contain node, attempt, status, timing, and timestamp only.

## Collections

| Collection | Purpose |
| --- | --- |
| `documents` | Tenant-scoped metadata and processing status |
| `chunks` | Text chunks, source metadata, and optional embeddings |
| `conversations` | Tenant-scoped conversation headers |
| `messages` | User/assistant messages and verified citations |
| `agent_runs` | Sanitized multi-agent execution traces |
| `tenant_api_keys` | SHA-256 API-key hashes and labels; never raw keys |

## Termination guarantee

The graph starts at the supervisor, retrieves, writes, and reviews. A reviewer rejection may route to retrieval only while `retrievalAttempts < 2`. The second rejection is converted to a safe insufficient-evidence result, and graph invocation also uses a recursion limit of 12.
