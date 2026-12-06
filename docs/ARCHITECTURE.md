# Architecture

Reuse an existing maintained stack if present. For a new app, use stable Next.js + TypeScript for UI/server, PostgreSQL for durable metadata, a Node worker with a durable queue (Redis/BullMQ or equivalent), and private object storage (S3-compatible or a protected local volume). Pin exact supported versions during implementation; do not use floating latest dependencies.

## Components
- Web/server: authentication, ownership checks, upload sessions, quotes, review, provider capability endpoints.
- Worker: normalization, curation, provider submission/polling, webhook reconciliation, exports and Drive sync.
- Database: characters, variants, assets, derivations, dataset versions, jobs, approvals, models, artifacts, cost ledger, integrations and audit events.
- Blob storage: originals, previews, control derivatives, datasets and model artifacts. PostgreSQL stores opaque object keys, never public image URLs.
- Provider adapters: Gemini, Magnific, ComfyUI and a verified external LoRA trainer.

## Job consistency
Create an outbox record and unique idempotency key in a transaction. Persist provider job ID as soon as accepted. On restart reconcile before resubmitting. Separate queued/submitting/submitted/running/succeeded/failed/cancelled/unknown.
Do not derive progress percentage from elapsed time. A synchronous response can still be an asynchronous internal job.
Webhooks must verify provider authenticity when supported and be idempotent; polling is the fallback.

## Storage
Original bytes are immutable, with SHA-256 and capture-group provenance. Derived previews and control maps point to originals. Dataset membership is a versioned snapshot with its own hash. Training artifacts record base model, format, compatible loader and source dataset hash.
Drive is optional archival/source storage, not the sole transactional job database. Use OAuth inside this app, not a ChatGPT connector token.

## Ubuntu deployment
Docker Compose services: web, worker, database, queue and optional object storage. Only web is exposed by default; data services remain internal. An HTTPS reverse proxy is required before external access.
The application server needs no GPU for API-only mode. Local ComfyUI/training is opt-in and separately provisioned.

## Suggested layout
apps/web, apps/worker, packages/core, packages/providers, prisma or migrations, tests, deploy.
Honor existing project conventions if an app has been added since this handoff.
