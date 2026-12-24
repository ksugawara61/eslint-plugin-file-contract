import { test } from "node:test";

import { expectExitCode } from "../../steps/expect-exit-code.mjs";
import { expectViolations } from "../../steps/expect-violations.mjs";
import { runTemporaryMode } from "../../steps/run-temporary-mode.mjs";
import { given } from "./given.mjs";

for (const engine of ["eslint", "oxlint"]) {
  test(`the temporary mode passes import and export groups in settings to file-contract with ${engine}`, () => {
    const project = given();
    const run = runTemporaryMode(project, { engine });
    expectViolations(run, project);
    expectExitCode(run, 1);
  });
}
