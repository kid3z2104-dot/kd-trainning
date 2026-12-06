# Data and private storage

The public repository contains source and sanitized examples. Keep originals, derived face data, dataset archives, embeddings, artifacts and live credentials in private storage outside Git.

## Asset fields
id, ownerId, characterId, variantId, sourceType(original/generated/enhanced), role(identity/pose/style/scene), reviewStatus, objectKey, sha256, captureGroupId, consentId, parentAssetId, createdAt.
SourceType is assigned from the ingestion/generation path, not trusted from a client payload.

## Reference conditioning
Identity requires approved original assets scoped to the selected character/variant. Pose should use keypoints/pose maps; style should use palette/material/clothing derivatives with faces excluded where possible. Scene should use a background without a foreign face.
Keep raw reference faces out of these secondary conditioning channels. A prompt alone cannot guarantee isolation; expose adapter limitations and reject unsupported routing instead of claiming a hard face lock.

## Access
Authentication and per-object ownership are mandatory on upload, preview, dataset, job, artifact and download routes. Signed URLs expire. Provider callbacks cannot change ownership.
Do not log image bytes, signed URLs, OAuth tokens or API keys. Redact error payloads before storing/displaying them.
Protect configured provider URLs from arbitrary user-controlled SSRF; allow only administrator-approved endpoints.
ZIP import must reject path traversal, symlinks, excessive expansion and unsupported binary types. Content validation wins over extension names.

## Deletion and retention
Keep a clear original/derivative lineage. Support removal of a character's data and derived exports, plus provider-side deletion where available. Explain limits for external retention and backups.
No automatic public sharing or Git commits of character media.
