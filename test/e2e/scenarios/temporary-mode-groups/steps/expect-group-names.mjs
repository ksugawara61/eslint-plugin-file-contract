import assert from "node:assert/strict";

import { FIXTURE_VIOLATIONS } from "../../../support/fixture-project.mjs";
import { reportsOf } from "../../../support/reports.mjs";

const VIOLATIONS_WITH_GROUPS = FIXTURE_VIOLATIONS.map(
  ([file, rule, message]) => [
    file,
    rule,
    message.replace(
      "Allowed imports: react.",
      "Allowed imports: react (react).",
    ),
  ],
);

/** file-contract names the import group it allows; the CLI exits with 1. */
export const expectGroupNames = (run, engine) => {
  assert.deepEqual(reportsOf(run, engine), VIOLATIONS_WITH_GROUPS);
  assert.equal(run.status, 1);
};
