# KD Character Studio

Build a real Ubuntu web app, Vietnamese UI, masculine cinematic old-money visual direction. This repository starts as a handoff package; no working dashboard or trained LoRA is implied.

Read docs/STATE_OF_WORK.md and docs/IMPLEMENTATION_PLAN.md first. Load other docs on demand. Inspect existing work before editing; preserve user changes. Use supported stable versions and a lockfile.

Critical invariants:
- Original identity photos, pose, style, scene and generated outputs have separate server-enforced provenance.
- Only approved original identity assets owned by the character owner may enter a training snapshot.
- Reference libraries are not LoRA training. Gemini reference generation is not LoRA inference.
- ComfyUI core workflow execution is not proof of a trainer. Verify trainer and artifact compatibility.
- Never mark paid jobs completed without provider evidence and verified usable outputs.
- Quotes, approvals and provider job IDs must survive restarts; no blind paid retries.
- Never commit private photos, face embeddings, dataset archives, weights, tokens or live credentials.
- UI integration status comes from capability/credential checks, not a filled text field.
- Do not invent similarity percentages, training progress, test passes or live deployment links.

Use relevant checks. Development mocks must be explicitly labeled and must not create production training records.
Finish with actual run instructions, completed/blocked features, verification evidence and cost where known.
