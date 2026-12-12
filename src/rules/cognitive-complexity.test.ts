import { runRuleTests } from "../test-utils/rule-tester.ts";
import { cognitiveComplexityRule } from "./cognitive-complexity.ts";

const elseThenLoop =
  "function check(user, items) { if (user) { if (user.admin) { grant(); } else { deny(); } for (const item of items) { if (item.done) { log(item); } } } }";

runRuleTests("cognitive-complexity", cognitiveComplexityRule, {
  invalid: [
    {
      code: elseThenLoop,
      errors: [
        {
          message:
            "Function check has a cognitive complexity of 9, but at most 8 is allowed. Split the function.",
        },
      ],
      name: "counts as SonarSource's specification by default",
      options: [{ max: 8 }],
    },
    {
      code: elseThenLoop,
      errors: [
        {
          message:
            "関数 check の認知的複雑度が 7 あります。上限は 6 です。関数を分割してください。",
        },
      ],
      name: "counts as Biome with the biome variant, in Japanese",
      options: [{ locale: "ja", max: 6, variant: "biome" }],
    },
    {
      code: "const useForm = (x) => { const submit = useCallback(() => { if (x) { if (x.y) {} } }, [x]); return submit; };",
      errors: [
        {
          message:
            "An anonymous function has a cognitive complexity of 3, but at most 2 is allowed. Split the function.",
        },
      ],
      name: "checks nested functions on their own",
      options: [{ max: 2 }],
    },
    {
      code: "function f(a) { if (a) { if (a) { if (a) { if (a) { if (a) { a && b || c && d; } } } } } }",
      errors: 1,
      name: "allows 15 by default",
    },
  ],
  valid: [
    { code: elseThenLoop, name: "allows up to max", options: [{ max: 9 }] },
    {
      code: elseThenLoop,
      name: "allows up to max with the biome variant",
      options: [{ max: 7, variant: "biome" }],
    },
  ],
});
