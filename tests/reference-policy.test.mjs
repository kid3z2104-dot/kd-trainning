import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { validateTrainingAssets, ReferencePolicyError } from "../packages/core/reference-policy.mjs";
const { context, cases } = JSON.parse(await readFile(new URL("../contracts/reference-policy.test-cases.json", import.meta.url), "utf8"));
for (const fixture of cases) {
  test(fixture.name, () => {
    if (fixture.expected === "ok") {
      const result = validateTrainingAssets(context, fixture.assets);
      assert.deepEqual(result, fixture.assets.map(asset => asset.id));
      assert.equal(Object.isFrozen(result), true);
    } else {
      assert.throws(() => validateTrainingAssets(context, fixture.assets), error => error instanceof ReferencePolicyError && error.code === fixture.expected);
    }
  });
}
test("invalid context is rejected", () => {
  assert.throws(() => validateTrainingAssets({}, cases[0].assets), error => error.code === "INVALID_CONTEXT");
});
