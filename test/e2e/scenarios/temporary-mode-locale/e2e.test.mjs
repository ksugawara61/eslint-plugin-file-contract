import { test } from "node:test";

import { given } from "./given.mjs";
import { expectJapaneseMessages } from "./steps/expect-japanese-messages.mjs";
import { runCli } from "./steps/run-cli.mjs";

test("the temporary mode passes a settings entry to every rule with ESLint", () => {
  const run = runCli(given());
  expectJapaneseMessages(run, "eslint");
});

test("the temporary mode passes a settings entry to every rule with oxlint", () => {
  const run = runCli(given(), "oxlint");
  expectJapaneseMessages(run, "oxlint");
});
