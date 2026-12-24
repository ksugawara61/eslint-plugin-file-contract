import assert from "node:assert/strict";

import { FIXTURE_VIOLATIONS } from "../../../support/fixture-project.mjs";
import { reportsOf } from "../../../support/reports.mjs";

/** The engine reports every violation in the fixture and exits with 1. */
export const expectFixtureViolations = (run, engine) => {
  assert.deepEqual(reportsOf(run, engine), FIXTURE_VIOLATIONS);
  assert.equal(run.status, 1);
};
