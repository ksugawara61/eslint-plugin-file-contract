import assert from "node:assert/strict";

/** The CLI names the unknown engine and exits with 2. */
export const expectUnknownEngine = (run) => {
  assert.match(run.stderr, /Unknown engine "biome"/);
  assert.equal(run.status, 2);
};
