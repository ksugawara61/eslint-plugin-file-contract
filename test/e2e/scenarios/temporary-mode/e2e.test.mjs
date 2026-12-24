import { test } from "node:test";

import { given } from "./given.mjs";
import { expectFixtureViolations } from "./steps/expect-fixture-violations.mjs";
import { runCli } from "./steps/run-cli.mjs";

test("the temporary mode checks a project without an ESLint config for the plugin", () => {
  const run = runCli(given());
  expectFixtureViolations(run, "eslint");
});

test("the temporary mode runs oxlint with --engine oxlint", () => {
  const run = runCli(given(), "oxlint");
  expectFixtureViolations(run, "oxlint");
});
