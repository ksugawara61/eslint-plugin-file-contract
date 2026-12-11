import { runRuleTests } from "../test-utils/rule-tester.ts";
import { fileContract } from "./file-contract.ts";

type Variant = "classic" | "modified";

/** Functions and their complexity, ported from the tests of oxlint's `complexity` rule. */
const CASES: [code: string, complexity: number, variant?: Variant][] = [
  ["function a(x) {}", 1],
  ["function a(x) {if (true) {return x;}}", 2],
  ["function a(x) {if (true) {return x;} else {return x+1;}}", 2],
  [
    "function a(x) {if (true) {return x;} else if (false) {return x+1;} else {return 4;}}",
    3,
  ],
  ["function a(x) {for(var i = 0; i < 5; i ++) {x ++;} return x;}", 2],
  ["function a(obj) {for(var i in obj) {obj[i] = 3;}}", 2],
  ["function a(obj) {for(var i of obj) {obj[i] = 3;}}", 2],
  [
    "function a(x) {for(var i = 0; i < 5; i ++) {if(i % 2 === 0) {x ++;}} return x;}",
    3,
  ],
  [
    "function a(obj) {if(obj){ for(var x in obj) {try {x.getThis();} catch (e) {x.getThat();}}} else {return false;}}",
    4,
  ],
  ["function a(x) {try {x.getThis();} catch (e) {x.getThat();}}", 2],
  ["function a(x) {return x === 4 ? 3 : 5;}", 2],
  ["function a(x) {return x === 4 ? 3 : (x === 3 ? 2 : 1);}", 3],
  ["function a(x) {return x || 4;}", 2],
  ["function a(x) {x && 4;}", 2],
  ["function a(x) {x ?? 4;}", 2],
  ["function a(x) {x ||= 4;}", 2],
  ["function a(x) {x &&= 4;}", 2],
  ["function a(x) {x ??= 4;}", 2],
  ["function a(x) {x = 4;}", 1],
  ["function a(x) {x |= 4;}", 1],
  ["function a(x) {x += 4;}", 1],
  ["function a(x) {x === 4;}", 1],
  [
    "function a(x) {switch(x){case 1: 1; break; case 2: 2; break; default: 3;}}",
    3,
  ],
  [
    "function a(x) {switch(x){case 1: 1; break; case 2: 2; break; default: if(x == 'foo') {5;};}}",
    4,
  ],
  [
    "function a(x) {switch(x){case 1: 1; break; case 2: 2; break; default: 3;}}",
    2,
    "modified",
  ],
  [
    "function a(x) {switch(x){case 1: 1; break; default: if(x == 'foo') {5;};}}",
    3,
    "modified",
  ],
  ["function a(x) {while(true) {'foo';}}", 2],
  ["function a(x) {do {'foo';} while (true)}", 2],
  [
    "function a(x) {(function() {while(true){'foo';}})(); (function() {while(true){'bar';}})();}",
    1,
  ],
  [
    "function a() { a || b; class C { x = c || d; static { e || f; } } g || h; }",
    3,
  ],
  ["function a(b) { b?.c; }", 2],
  ["function a(b) { b?.['c']; }", 2],
  ["function a(b) { b?.c; d || e; }", 3],
  ["function a(b) { b?.c?.d; }", 3],
  ["function a(b) { b?.c.d?.e; }", 3],
  ["function a(b) { b?.c?.(); }", 3],
  ["function a(b) { b?.c?.()?.(); }", 4],
  ["function a(b = '') {}", 2],
  ["function a(b) { const { c = '' } = b; }", 2],
  ["function a(b) { const [ c = '' ] = b; }", 2],
];

const optionsFor = (max: number, variant: Variant = "classic") => [
  {
    exports: [{ complexity: { max, variant }, kind: "function" }],
    role: "util.ts",
  },
];

runRuleTests("file-contract complexity", fileContract, {
  invalid: [
    ...CASES.map(([code, complexity, variant]) => ({
      code: `export ${code}`,
      errors: [
        {
          message: `In util.ts, function a has a complexity of ${complexity}, but at most ${complexity - 1} is allowed. Split the function.`,
        },
      ],
      name: `${code} is ${complexity}${variant ? ` (${variant})` : ""}`,
      options: optionsFor(complexity - 1, variant),
    })),
    {
      code: "export const a = (x) => x ? 1 : 2;",
      errors: [
        {
          message:
            "util.ts では関数 a の複雑度が 2 あります。上限は 1 です。関数を分割してください。",
        },
      ],
      name: "checks an exported arrow function, in Japanese",
      options: [
        {
          exports: [{ complexity: 1, kind: "function" }],
          locale: "ja",
          role: "util.ts",
        },
      ],
    },
  ],
  valid: [
    ...CASES.map(([code, complexity, variant]) => ({
      code: `export ${code}`,
      name: `${code} is at most ${complexity}${variant ? ` (${variant})` : ""}`,
      options: optionsFor(complexity, variant),
    })),
    {
      code: "const helper = (x) => x ? 1 : 2;\nexport const a = () => helper;",
      name: "does not check functions that are not exported",
      options: [
        {
          declarations: ["function"],
          exports: [{ complexity: 1, kind: "function" }],
          role: "util.ts",
        },
      ],
    },
  ],
});
