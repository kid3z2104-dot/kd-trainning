# True LoRA training

## Dataset admission
An asset is eligible only if it is an approved original identity photograph, has matching owner/character/variant scope and has a valid consent record. Pose, style, scene, generated and enhanced assets are rejected by the server.
Store source checksums and provenance independently of mutable UI labels. Preserve originals; derive orientation-normalized, metadata-stripped training copies without AI face enhancement.
Check exact/perceptual duplicates, blur, small faces, heavy filters, occlusion, bystanders and capture bursts. Warnings are aids, not automatic claims of identity.

## Split and caption
Split by capture group/session to reduce leakage. Related crops and near-duplicates must stay in one split. Do not claim the previously prepared four held-out photos are fully independent.
Captions describe variable clothes, pose, scene and accessories consistently with a selected trigger token. Different glasses/hair appearances should be selected deliberately, not averaged.
Freeze dataset contents, captions, split and checksums in an immutable version.

## Provider decision
The app server calls a verified GPU training service or separately managed trainer; no CPU training is implied.
Record supported base model, actual training method, dataset limits, region/privacy terms, expected artifact type and whether weights are downloadable. Choose a compatible generation runtime before starting.
Magnific reference libraries and Gemini prompts are not substitutes for this step.
Do not invent steps/rank/learning-rate defaults independent of the selected base model. Use the trainer's documented preset, show the concrete config in the quote and keep it reproducible.

## Paid workflow
draft dataset → curated → frozen → quoted → approved → submitting → provider accepted → running → artifact verified → evaluation pending → approved or rejected.
Budget/approval is checked server-side. Submission and reconciliation are idempotent. An uncertain submission remains unknown until reconciled.
A provider job returning success without a verifiable trained model resource/artifact is not a usable trained model.
For exported weights, verify size, hash, format, metadata and compatible base model. Prefer safetensors when supported; never unpickle arbitrary downloaded weights.
For remote-only trained resources, state that export is unavailable and retain provider resource metadata. Do not promise a downloadable file.

## Evaluation
Generate only explicitly approved evaluation jobs on a compatible loader. Compare with held-out originals and the requested appearance across a few varied scenes. Report defects and uncertainty, not a fabricated perfect score.
Face-similarity tooling is optional and license-dependent, uses authorized character references only, and needs a calibrated threshold; no universal 100% score.
Store review notes and human approval. Synthetic evaluation images never automatically become training originals.

## Model memory
Accuracy does not improve by merely saving more generated pictures. Improvement means a reviewed new original dataset version, a new training run, and measured evaluation against the previous model with rollback.
