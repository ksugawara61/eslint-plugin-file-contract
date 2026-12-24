import assert from "node:assert/strict";

import { FIXTURE_VIOLATIONS } from "../../../support/fixture-project.mjs";
import { reportsOf } from "../../../support/reports.mjs";

/** ESLint reports every violation in the fixture and exits with 1. */
export const expectFixtureViolations = (run) => {
  assert.deepEqual(reportsOf(run, "eslint"), FIXTURE_VIOLATIONS);
  assert.equal(run.status, 1);
};
