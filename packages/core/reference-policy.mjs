export class ReferencePolicyError extends Error {
  constructor(code, assetId = null) {
    super(code);
    this.name = "ReferencePolicyError";
    this.code = code;
    this.assetId = assetId;
  }
}
export function validateTrainingAssets(context, assets) {
  if (!context?.ownerId || !context?.characterId || !context?.variantId) {
    throw new ReferencePolicyError("INVALID_CONTEXT");
  }
  if (!Array.isArray(assets) || assets.length === 0) {
    throw new ReferencePolicyError("EMPTY_DATASET");
  }
  const ids = new Set();
  const hashes = new Set();
  const accepted = [];
  for (const asset of assets) {
    if (!asset || typeof asset.id !== "string" || !asset.id) {
      throw new ReferencePolicyError("INVALID_ASSET");
    }
    const reject = code => { throw new ReferencePolicyError(code, asset.id); };
    if (asset.ownerId !== context.ownerId) reject("OWNER_MISMATCH");
    if (asset.characterId !== context.characterId) reject("CHARACTER_MISMATCH");
    if (asset.variantId !== context.variantId) reject("VARIANT_MISMATCH");
    if (asset.sourceType !== "original") reject("NOT_ORIGINAL");
    if (asset.role !== "identity") reject("NOT_IDENTITY");
    if (asset.reviewStatus !== "approved") reject("NOT_APPROVED");
    if (asset.consentApproved !== true) reject("CONSENT_REQUIRED");
    if (typeof asset.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(asset.sha256)) reject("INVALID_HASH");
    if (ids.has(asset.id) || hashes.has(asset.sha256)) reject("DUPLICATE_ASSET");
    ids.add(asset.id); hashes.add(asset.sha256);
    accepted.push(asset.id);
  }
  return Object.freeze(accepted);
}
// Input asset metadata must be fetched server-side from trusted storage.
// Never pass client-authored provenance directly to this validator.
// Group-aware validation splitting and immutable snapshotting are additional steps.
