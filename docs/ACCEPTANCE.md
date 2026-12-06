# Acceptance criteria

## Functional
- Authenticated owner creates a character and independent appearance variants.
- Original upload/import, preview, provenance, duplicate review and role labels persist after restart.
- Dataset freeze rejects non-original or mismatched assets even through a direct API request.
- Provider setup distinguishes unconfigured, unsupported, healthy and failed.
- Gemini produces a real saved image with configured credentials; missing credentials remain a clear setup state.
- Magnific performs only verified supported calls; reference-library creation is never reported as training.
- ComfyUI graph validation catches missing nodes/models before submission; accepted prompt_id survives restart and outputs are retrieved.
- True LoRA flow produces a verifiable trained artifact/resource and compatible inference path.
- Generation, review, approval and export preserve lineage and chosen appearance.
- Drive can be connected later without blocking local/private-storage work.

## Failure and cost tests
- Double-click start and repeated webhook do not create/charge a second job.
- A timed-out submission is reconciled before retry.
- Expired/changed quotes and exceeded budgets cannot start a paid job.
- Replayed callback cannot overwrite a terminal result or ownership.
- Failed or unavailable outputs are not displayed as completed.
- Provider estimates and actual billing remain distinct.

## Privacy and reference tests
- Cross-owner asset/dataset/model IDs are denied.
- Pose/style/scene/generated/enhanced assets cannot enter training by changing a client field.
- Raw foreign faces cannot reach identity conditioning through pose/style/scene mappings.
- Secrets and personal media are absent from Git history and built client bundles.
- A no-glasses job does not silently select the glasses variant.

## Ubuntu verification
Run meaningful unit/integration checks, production build and service startup. Verify browser flows at desktop and 360px, labels/focus and real error states. Restart services and verify job/data durability.
Use mocks for automated tests with explicit mock labels. Live paid smoke tests require concrete approval and a quoted limit.
Document exact commands, revisions and checks actually run; blocked tests stay blocked.
