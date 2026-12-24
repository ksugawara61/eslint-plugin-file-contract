import assert from "node:assert/strict";

/** The run exits with the code: 1 for lint errors, 2 for a usage error. */
export const expectExitCode = (run, code) => {
  assert.equal(run.status, code);
};
