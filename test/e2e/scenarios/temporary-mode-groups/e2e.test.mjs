import { test } from "node:test";

import { given } from "./given.mjs";
import { expectGroupNames } from "./steps/expect-group-names.mjs";
import { runCli } from "./steps/run-cli.mjs";

for (const engine of ["eslint", "oxlint"]) {
  test(`the temporary mode passes import and export groups in settings to file-contract with ${engine}`, () => {
    const run = runCli(given(), engine);
    expectGroupNames(run, engine);
  });
}
