# Implementation plan

Each phase ends with a running/verifiable slice; do not stop at a static mockup.

1. Inspect repo and Ubuntu. Record versions, choose a supported stack and create a concise architecture decision. Preserve this handoff.
2. Scaffold authenticated web/server, durable database/storage, owner setup and a real dashboard shell.
3. Implement character variants, original uploads, lineage, ZIP import validation and role-aware asset review.
4. Implement the server reference policy, dataset curation, grouped splits, captions and immutable snapshots. Test rejection cases.
5. Add provider configuration/capability checks. Wire Gemini image generation as the first real media path.
6. Add Magnific adapter only against verified official API/MCP gateway capabilities. Wire enhancement/review separately from training.
7. Add ComfyUI API-format workflow import, typed input mapping, node/model preflight, queue/history/events and output retrieval.
8. Add real LoRA trainer adapter, quotes, approvals, budget reservation, outbox, callback/polling reconciliation and model artifact verification.
9. Add compatible LoRA inference, evaluation against held-out originals, approval, rollback and export. Keep synthetic outputs out of original datasets.
10. Add optional Drive OAuth import/archive. Do not hold independent work for credentials.
11. Harden authorization, error reporting, secrets, backups and restart behavior. Complete relevant acceptance checks.
12. Deliver source, lockfile, migrations, environment template, tested Ubuntu deployment files, actual commands and verification evidence.

## Stop conditions
A missing provider key blocks that live integration, not the rest of the app. Unsupported training blocks a paid training action, not the dashboard. Ask only for information or an external change actually required for the next dependent step.
Do not silently change provider, run a costly batch or download multi-GB model weights to the app server.
