import type { Rule } from "@oxlint/plugins";
import tsParser from "@typescript-eslint/parser";
import {
  type Rule as EslintRule,
  RuleTester as EslintRuleTester,
} from "eslint";
import { RuleTester as OxlintRuleTester } from "oxlint/plugins-dev";
import { describe, it } from "vitest";

OxlintRuleTester.describe = describe;
OxlintRuleTester.it = it;
EslintRuleTester.describe = describe;
EslintRuleTester.it = it;

type Tests = Parameters<OxlintRuleTester["run"]>[2];

const oxlint = new OxlintRuleTester({
  languageOptions: { parserOptions: { lang: "tsx" } },
});

const eslint = new EslintRuleTester({
  languageOptions: {
    parser: tsParser,
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
});

/**
 * Runs the same cases with oxlint's and ESLint's RuleTester, parsing code as TSX.
 * Each case's `name` becomes the test name.
 * Expect only `line` for locations: the two testers count `column` differently.
 */
export const runRuleTests = (name: string, rule: Rule, tests: Tests) => {
  describe("oxlint", () => {
    oxlint.run(name, rule, tests);
  });
  describe("eslint", () => {
    eslint.run(
      name,
      rule as unknown as EslintRule.RuleModule,
      tests as Parameters<EslintRuleTester["run"]>[2],
    );
  });
};
