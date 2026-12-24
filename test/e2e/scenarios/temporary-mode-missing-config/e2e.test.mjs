import { test } from "node:test";

import { expectError } from "../../steps/expect-error.mjs";
import { expectExitCode } from "../../steps/expect-exit-code.mjs";
import { runTemporaryMode } from "../../steps/run-temporary-mode.mjs";
import { given } from "./given.mjs";

test("the temporary mode exits with 2 when the config is missing", () => {
  const run = runTemporaryMode(given());
  expectError(run, /Config file not found/);
  expectExitCode(run, 2);
});
