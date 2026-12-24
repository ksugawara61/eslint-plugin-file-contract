import { test } from "node:test";

import { given } from "./given.mjs";
import { expectConfigNotFound } from "./steps/expect-config-not-found.mjs";
import { runCli } from "./steps/run-cli.mjs";

test("the temporary mode exits with 2 when the config is missing", () => {
  const run = runCli(given());
  expectConfigNotFound(run);
});
