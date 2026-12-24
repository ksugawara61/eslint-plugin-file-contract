import { test } from "node:test";

import { expectError } from "../../steps/expect-error.mjs";
import { expectExitCode } from "../../steps/expect-exit-code.mjs";
import { runTemporaryMode } from "../../steps/run-temporary-mode.mjs";
import { given } from "./given.mjs";

test("the temporary mode exits with 2 on an unknown engine", () => {
  const run = runTemporaryMode(given(), { engine: "biome" });
  expectError(run, /Unknown engine "biome"/);
  expectExitCode(run, 2);
});
