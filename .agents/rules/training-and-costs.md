---
trigger: model_decision
description: "Use when implementing paid provider calls, LoRA training, model artifacts, quotes or job retries."
---
# Training and cost integrity
Load docs/INTEGRATIONS.md and docs/TRAINING_LORA.md.
Verify live provider capabilities and official endpoints before wiring a paid path.
Freeze dataset/model/config in an expiring quote. Reserve budget atomically.
Persist an idempotency key and outbox/job record before submission.
If submission times out, reconcile the existing provider operation; never blindly submit again.
Separate estimate, reserved amount and actual charge; preserve units/currency.
Do not label a reference library, upscaled image or prompt memory a trained LoRA.
A trained model requires a provider-confirmed successful training operation plus a verified trained artifact/resource and compatible base-model metadata.
