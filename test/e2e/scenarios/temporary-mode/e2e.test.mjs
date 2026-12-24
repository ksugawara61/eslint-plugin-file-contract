import { test } from "node:test";

import { expectExitCode } from "../../steps/expect-exit-code.mjs";
import { expectViolations } from "../../steps/expect-violations.mjs";
import { runTemporaryMode } from "../../steps/run-temporary-mode.mjs";
import { given } from "./given.mjs";

test("the temporary mode checks a project without an ESLint config for the plugin", () => {
  const project = given();
  const run = runTemporaryMode(project);
  expectViolations(run, project);
  expectExitCode(run, 1);
});

test("the temporary mode runs oxlint with --engine oxlint", () => {
  const project = given();
  const run = runTemporaryMode(project, { engine: "oxlint" });
  expectViolations(run, project);
  expectExitCode(run, 1);
});
