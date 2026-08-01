# Zero-Cost Deployment Options

## Local Node

Run Ollama and the API on one workstation. Use MongoDB Atlas M0 Free for persistence and Vector Search. This is the verified setup and requires no paid service.

```powershell
ollama serve
npm.cmd run build
npm.cmd start
```

## Dockerized API

The provided Dockerfile packages only the Node API. Ollama remains on the host so model files and GPU access stay local. Atlas M0 remains the external free database.

```powershell
docker compose build
docker compose up
```

The ignored `.env` must contain the Atlas URI, database name, explicit CORS origins, and `AUTH_REQUIRED=true`. `compose.yaml` maps Ollama to `host.docker.internal:11434`. Docker itself was not installed in the verified development environment, so the image definition is statically reviewed but not locally built there.

## Production Caveats

- M0 has free-tier throughput and storage constraints; it must never be silently upgraded.
- This project does not provide TLS termination. Put it behind a trusted local reverse proxy when exposing it beyond localhost.
- Set `TRUST_PROXY=true` only behind a correctly configured trusted proxy.
- Generate tenant API keys with `npm.cmd run auth:create-key -- --tenant <tenant>`, store the one-time value securely, and never commit it.
- Ollama model availability, host sleep, and workstation capacity affect uptime.
