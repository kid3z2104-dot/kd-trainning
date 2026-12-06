---
trigger: model_decision
description: "Use when implementing character assets, datasets, reference conditioning or identity evaluation."
---
# Identity and reference separation
Load docs/TRAINING_LORA.md and docs/DATA_AND_PRIVACY.md.
Preserve original bytes and provenance. Renaming a file or editing role in a request cannot make an AI output an original.
Enforce owner, character, variant and consent scope server-side.
Reject pose/style/scene/generated assets from training even when passed directly to the API.
Use pose maps/keypoints and face-excluded style derivatives where supported, rather than raw foreign faces.
A textual prompt is not an isolation boundary. Explain unsupported separation and block unsafe routing instead of claiming certainty.
Keep current-glasses and classic-no-glasses references separate. Generated review sheets do not automatically enter identity references or datasets.
