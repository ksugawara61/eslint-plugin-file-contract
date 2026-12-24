import assert from "node:assert/strict";

/** The run writes a matching message to stderr. */
export const expectError = (run, pattern) => {
  assert.match(run.stderr, pattern);
};
