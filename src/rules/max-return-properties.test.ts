import { runRuleTests } from "../test-utils/rule-tester.ts";
import { maxReturnProperties } from "./max-return-properties.ts";

const max2 = [{ max: 2 }];

runRuleTests("max-return-properties", maxReturnProperties, {
  invalid: [
    {
      code: "const useMenu = () => { const [a, setA] = useState(0); return { a, setA, ...rest }; };",
      errors: [
        {
          message:
            "Function useMenu returns an object with 3 properties, but at most 2 are allowed. Split the function or the object.",
        },
      ],
      name: "counts a returned object literal, a spread as 1",
      options: max2,
    },
    {
      code: "const make = () => ({ a: 1, b: 2, c: 3 }) as const;",
      errors: 1,
      name: "checks an arrow function's expression body through `as`",
      options: max2,
    },
    {
      code: "type Result = { a: string; b: string; c: string }; async function load(): Promise<Result> { return fetchResult(); }",
      errors: [
        {
          message:
            "Function load returns an object with 3 properties, but at most 2 are allowed. Split the function or the object.",
        },
      ],
      name: "counts the return type, through Promise",
      options: max2,
    },
    {
      code: "const useMenu = () => { const select = useCallback(() => { return { a: 1, b: 2, c: 3 }; }, []); return { select }; };",
      errors: [
        {
          message:
            "無名関数が返すオブジェクトのプロパティが 3 個あります。上限は 2 個です。関数かオブジェクトを分割してください。",
        },
      ],
      name: "checks callbacks inside hooks on their own, in Japanese",
      options: [{ locale: "ja", max: 2 }],
    },
    {
      code: "const f = () => ({ a: 1, b: 2, c: 3, d: 4, e: 5, f: 6, g: 7, h: 8, i: 9, j: 10, k: 11 });",
      errors: 1,
      name: "allows 10 properties by default",
    },
    {
      code: "const useMenu = () => { return { a: 1, b: { c: 1, d: { e: 2 } } }; };",
      errors: [
        {
          message:
            "Function useMenu returns an object with 3 properties, but at most 2 are allowed. Split the function or the object.",
        },
      ],
      name: "counts the properties of nested object literals instead of the object itself",
      options: max2,
    },
    {
      code: "const useMenu = () => ({ a: 1, b: { c: 2, d: 3 } as const });",
      errors: 1,
      name: "sees a nested object literal through `as`",
      options: max2,
    },
    {
      code: "const useMenu = (): { a: string; b: { c: string; d: string } } => load();",
      errors: [
        {
          message:
            "Function useMenu returns an object with 3 properties, but at most 2 are allowed. Split the function or the object.",
        },
      ],
      name: "counts the members of object types written inline in the return type",
      options: max2,
    },
  ],
  valid: [
    {
      code: "const useMenu = () => ({ a: 1, b: {} });",
      name: "counts an empty nested object as 1",
      options: max2,
    },
    {
      code: "type Data = { c: string; d: string; e: string };\nconst useMenu = (): { a: string; data: Data } => load();",
      name: "counts a property typed with a named type as 1",
      options: max2,
    },
    {
      code: "const f = () => { const x = { a: 1, b: 2, c: 3 }; return x; };",
      name: "ignores objects it does not see returned",
      options: max2,
    },
    {
      code: "const f = () => ({ a: 1, b: 2, c: 3, d: 4, e: 5, f: 6, g: 7, h: 8, i: 9, j: 10 });",
      name: "allows the default of 10",
    },
  ],
});
