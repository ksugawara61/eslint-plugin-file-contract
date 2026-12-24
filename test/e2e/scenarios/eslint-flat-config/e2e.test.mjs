import { test } from "node:test";

import { given } from "./given.mjs";
import { expectFixtureViolations } from "./steps/expect-fixture-violations.mjs";
import { lintWithEslint } from "./steps/lint-with-eslint.mjs";

test("ESLint loads the built plugin through flat config", () => {
  const run = lintWithEslint(given());
  expectFixtureViolations(run);
});
