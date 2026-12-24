import assert from "node:assert/strict";

import { reportsOf } from "../support/reports.mjs";

/** The run reports exactly the project's violating "file rule" pairs, whatever the messages say. */
export const expectViolatingRules = (run, project) => {
  const rules = new Set(
    reportsOf(run).map(([file, rule]) => `${file} ${rule}`),
  );
  assert.deepEqual([...rules].toSorted(), project.violatingRules);
};
