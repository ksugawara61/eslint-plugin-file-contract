import { test } from "node:test";

import { expectExitCode } from "../../steps/expect-exit-code.mjs";
import { expectViolatingRules } from "../../steps/expect-violating-rules.mjs";
import { runTemporaryMode } from "../../steps/run-temporary-mode.mjs";
import { given } from "./given.mjs";

test("the temporary mode applies the size limits with ESLint core rules and the plugin's rules", () => {
  const project = given();
  const run = runTemporaryMode(project);
  expectViolatingRules(run, project);
  expectExitCode(run, 1);
});

test("the temporary mode applies the size limits with oxlint's built-in rules", () => {
  const project = given();
  const run = runTemporaryMode(project, { engine: "oxlint" });
  expectViolatingRules(run, project);
  expectExitCode(run, 1);
});
