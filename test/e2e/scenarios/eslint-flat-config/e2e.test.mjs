import { test } from "node:test";

import { expectExitCode } from "../../steps/expect-exit-code.mjs";
import { expectViolations } from "../../steps/expect-violations.mjs";
import { runEslint } from "../../steps/run-eslint.mjs";
import { given } from "./given.mjs";

test("ESLint loads the built plugin through flat config", () => {
  const project = given();
  const run = runEslint(project);
  expectViolations(run, project);
  expectExitCode(run, 1);
});
