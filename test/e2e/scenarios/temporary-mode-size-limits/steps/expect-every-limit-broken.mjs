import assert from "node:assert/strict";

import { violatingRulesOf } from "../../../support/reports.mjs";

const LIMIT_RULES = [
  "complexity",
  "max-lines",
  "max-lines-per-function",
  "max-param-properties",
  "max-params",
  "max-return-properties",
].map((rule) => `src/features/menu/service.ts ${rule}`);

/** service.ts breaks every size limit, and nothing else is reported; the CLI exits with 1. */
export const expectEveryLimitBroken = (run, engine) => {
  assert.deepEqual(violatingRulesOf(run, engine), LIMIT_RULES);
  assert.equal(run.status, 1);
};
