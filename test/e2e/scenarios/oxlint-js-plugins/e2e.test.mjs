import { test } from "node:test";

import { expectExitCode } from "../../steps/expect-exit-code.mjs";
import { expectViolations } from "../../steps/expect-violations.mjs";
import { runOxlint } from "../../steps/run-oxlint.mjs";
import { given } from "./given.mjs";

test("oxlint loads the built plugin through jsPlugins", () => {
  const project = given();
  const run = runOxlint(project);
  expectViolations(run, project);
  expectExitCode(run, 1);
});
