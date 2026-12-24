import assert from "node:assert/strict";

import { reportsOf, sorted } from "../support/reports.mjs";

/** The run reports exactly the project's violations, in any order. */
export const expectViolations = (run, project) => {
  assert.deepEqual(sorted(reportsOf(run)), project.violations);
};
