import { runRuleTests } from "../test-utils/rule-tester.ts";
import { fileContract } from "./file-contract.ts";

/** Functions and their cognitive complexity under SonarSource's specification. */
const CASES: [code: string, complexity: number, name: string][] = [
  ["function a() {}", 0, "starts at 0"],
  ["function a(x) { if (x) {} }", 1, "if adds 1"],
  [
    "function a(x, y) { if (x) { if (y) {} } }",
    3,
    "a nested if adds its nesting level",
  ],
  [
    "function a(x, y) { if (x) {} else if (y) {} else {} }",
    3,
    "else if and else add 1 each",
  ],
  [
    "function a(x, y, z) { if (x) { if (y) {} else if (z) {} else {} } }",
    5,
    "else if and else add no nesting level",
  ],
  [
    "function a(x, y, z) { if (x) { if (y) {} else {} if (z) {} } }",
    6,
    "an if after an else keeps its nesting level",
  ],
  [
    "function a(x) { switch (x) { case 1: return 1; case 2: return 2; default: return 0; } }",
    1,
    "a switch adds 1 in all",
  ],
  [
    "function sumOfPrimes(max) { let total = 0; OUT: for (let i = 1; i <= max; ++i) { for (let j = 2; j < i; ++j) { if (i % j === 0) { continue OUT; } } total += i; } return total; }",
    7,
    "the specification's sumOfPrimes example",
  ],
  [
    "function a(x) { while (x) {} do {} while (x); for (const y of x) {} for (const y in x) {} }",
    4,
    "loops add 1 each",
  ],
  [
    "function a(x, y) { return x ? (y ? 1 : 2) : 3; }",
    3,
    "a nested conditional expression adds its nesting level",
  ],
  [
    "function a(x, y) { try { if (x) {} } catch (e) { if (y) {} } finally {} }",
    4,
    "catch adds 1 and nests; try and finally add nothing",
  ],
  [
    "function a(x, y, z) { return x && y && z; }",
    1,
    "a sequence of the same operator adds 1",
  ],
  [
    "function a(x, y, z) { return x && y || z; }",
    2,
    "each change of operator adds 1",
  ],
  [
    "function a(x, y, z) { return x && (y && z); }",
    1,
    "parentheses do not split a sequence",
  ],
  [
    "function a(w, x, y, z) { return w && x || y && z; }",
    3,
    "a sequence that comes back to an operator adds again",
  ],
  [
    "function a(x, y) { x ||= y; return x?.y ?? 1; }",
    1,
    "logical assignments and optional chains add nothing, ?? adds 1",
  ],
  [
    "function a(x) { g(() => { if (x) {} }); if (x) {} }",
    1,
    "a nested function adds nothing to the outer one",
  ],
];

/** The same functions under Biome's counting, where it differs from the specification. */
const BIOME_CASES: [code: string, complexity: number, name: string][] = [
  ["function a(x) { if (x) {} }", 1, "if adds 1"],
  [
    "function a(x, y) { if (x) { if (y) {} } }",
    3,
    "a nested if adds its nesting level",
  ],
  [
    "function a(x, y) { if (x) {} else if (y) {} else {} }",
    3,
    "else if and else add 1 each",
  ],
  [
    "function a(x, y, z) { if (x) { if (y) {} else {} if (z) {} } }",
    5,
    "leaving an else takes one level off the nesting",
  ],
  ["function a() { try {} finally {} }", 1, "finally adds 1"],
  [
    "function a(x, y, z) { return x && (y && z); }",
    2,
    "parentheses split a sequence",
  ],
  [
    "function a(x, y, z) { return x && y || z; }",
    2,
    "each change of operator adds 1",
  ],
  [
    "function a() { OUT: for (;;) { break OUT; } }",
    2,
    "a labelled break adds 1",
  ],
];

const optionsFor = (max: number) => [
  {
    exports: [{ cognitiveComplexity: max, kind: "function" }],
    role: "util.ts",
  },
];

runRuleTests("file-contract cognitive complexity", fileContract, {
  invalid: [
    ...CASES.filter(([, complexity]) => complexity > 0).map(
      ([code, complexity, name]) => ({
        code: `export ${code}`,
        errors: [
          {
            message: `In util.ts, function ${/function (\w+)/.exec(code)?.[1]} has a cognitive complexity of ${complexity}, but at most ${complexity - 1} is allowed. Split the function.`,
          },
        ],
        name,
        options: optionsFor(complexity - 1),
      }),
    ),
    ...BIOME_CASES.map(([code, complexity, name]) => ({
      code: `export ${code}`,
      errors: [
        {
          message: `In util.ts, function a has a cognitive complexity of ${complexity}, but at most ${complexity - 1} is allowed. Split the function.`,
        },
      ],
      name: `biome: ${name}`,
      options: [
        {
          exports: [
            {
              cognitiveComplexity: { max: complexity - 1, variant: "biome" },
              kind: "function",
            },
          ],
          role: "util.ts",
        },
      ],
    })),
    {
      code: "export function a(x) { g(() => { if (x) {} }); }",
      errors: [
        {
          message:
            "In util.ts, an anonymous function has a cognitive complexity of 2, but at most 1 is allowed. Split the function.",
        },
      ],
      name: "biome: a nested function counts on its own, one level deeper",
      options: [
        {
          cognitiveComplexity: { max: 1, variant: "biome" },
          exports: [{ kind: "function" }],
          role: "util.ts",
        },
      ],
    },
    {
      code: "const helper = (x) => x ? 1 : 2;\nexport const useA = (x) => { const b = () => (x ? 1 : 2); return x ? b : null; };",
      errors: [
        {
          line: 1,
          message:
            "util.ts では関数 helper の認知的複雑度が 1 あります。上限は 0 です。関数を分割してください。",
        },
        {
          line: 2,
          message:
            "util.ts では関数 b の認知的複雑度が 1 あります。上限は 0 です。関数を分割してください。",
        },
      ],
      name: "limits every function with the contract's cognitiveComplexity, except exports whose entry sets a limit, in Japanese",
      options: [
        {
          cognitiveComplexity: 0,
          declarations: ["function"],
          exports: [{ cognitiveComplexity: 2, kind: "function" }],
          locale: "ja",
          role: "util.ts",
        },
      ],
    },
  ],
  valid: [
    ...BIOME_CASES.map(([code, complexity, name]) => ({
      code: `export ${code}`,
      name: `biome: ${name} (at most ${complexity})`,
      options: [
        {
          exports: [
            {
              cognitiveComplexity: { max: complexity, variant: "biome" },
              kind: "function",
            },
          ],
          role: "util.ts",
        },
      ],
    })),
    ...CASES.map(([code, complexity, name]) => ({
      code: `export ${code}`,
      name: `${name} (at most ${complexity})`,
      options: optionsFor(complexity),
    })),
    {
      code: "export const a = (x) => { const b = () => (x ? (x ? 1 : 2) : 3); return b; };",
      name: "counts a nested function on its own from nesting level 0",
      options: [
        {
          cognitiveComplexity: 3,
          exports: [{ kind: "function" }],
          role: "util.ts",
        },
      ],
    },
  ],
});
