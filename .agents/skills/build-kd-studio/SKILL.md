---
name: build-kd-studio
description: Implement and verify the Ubuntu KD Character Studio dashboard, provider integrations and true LoRA workflow from this repository.
---
# Build KD Character Studio
1. Read AGENTS.md, docs/STATE_OF_WORK.md and docs/IMPLEMENTATION_PLAN.md. Inspect the current tree, Git status and existing app.
2. Check Ubuntu tooling without printing secrets. Read docs/UBUNTU_DEPLOYMENT.md. Prefer the existing stack; for a new app follow docs/ARCHITECTURE.md.
3. Implement a running authenticated dashboard and durable character/asset metadata first.
4. Implement dataset curation and reference policy, then test the rejection cases in contracts/reference-policy.test-cases.json.
5. Add capability-aware provider adapters following contracts/provider.ts and docs/INTEGRATIONS.md. Check official docs and save verified capability notes.
6. Implement quote, budget reservation, outbox, job reconciliation, artifacts and evaluation. Read docs/TRAINING_LORA.md before any training path.
7. Wire real image generation and ComfyUI workflow execution. Keep provider failures visible and credentials server-side.
8. Add review/approval, export and optional Drive sync.
9. Run relevant checks, production build, restart/persistence test and desktop/mobile verification.
10. Deliver actual Ubuntu startup commands, known limitations and verified URLs. Do not run paid jobs as hidden tests.
Do not load all docs or all provider payloads into every prompt. Keep status notes concise and source-linked.
