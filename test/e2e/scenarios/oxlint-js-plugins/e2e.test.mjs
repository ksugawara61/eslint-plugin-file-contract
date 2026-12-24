import { test } from "node:test";

import { given } from "./given.mjs";
import { expectFixtureViolations } from "./steps/expect-fixture-violations.mjs";
import { lintWithOxlint } from "./steps/lint-with-oxlint.mjs";

test("oxlint loads the built plugin through jsPlugins", () => {
  const run = lintWithOxlint(given());
  expectFixtureViolations(run);
});
