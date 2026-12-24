import assert from "node:assert/strict";

/** The CLI says the config file is missing and exits with 2. */
export const expectConfigNotFound = (run) => {
  assert.match(run.stderr, /Config file not found/);
  assert.equal(run.status, 2);
};
