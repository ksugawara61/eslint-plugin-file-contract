import { test } from "node:test";

import { given } from "./given.mjs";
import { expectEveryLimitBroken } from "./steps/expect-every-limit-broken.mjs";
import { runCli } from "./steps/run-cli.mjs";

test("the temporary mode applies the size limits with ESLint core rules and the plugin's rules", () => {
  const run = runCli(given());
  expectEveryLimitBroken(run, "eslint");
});

test("the temporary mode applies the size limits with oxlint's built-in rules", () => {
  const run = runCli(given(), "oxlint");
  expectEveryLimitBroken(run, "oxlint");
});
