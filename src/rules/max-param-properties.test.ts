import { runRuleTests } from "../test-utils/rule-tester.ts";
import { maxParamProperties } from "./max-param-properties.ts";

const max2 = [{ max: 2 }];

runRuleTests("max-param-properties", maxParamProperties, {
  invalid: [
    {
      code: "const useMenu = ({ a, b, c }) => a;",
      errors: [
        {
          message:
            "The 1st parameter of function useMenu has 3 properties, but at most 2 are allowed. Split the function or the object.",
        },
      ],
      name: "counts destructured keys",
      options: max2,
    },
    {
      code: "function f(x: number, options: { a: string; b: string; c?: string }) {}",
      errors: [
        {
          message:
            "The 2nd parameter of function f has 3 properties, but at most 2 are allowed. Split the function or the object.",
        },
      ],
      name: "counts an inline type and names the position",
      options: max2,
    },
    {
      code: "type Base = { a: string }; interface Props { b: string; c: string } const Menu = (props: Base & Props) => null;",
      errors: 1,
      name: "follows aliases and interfaces in the file, adding up intersections",
      options: max2,
    },
    {
      code: "type Props = { a: string; b: string; c: string }; const Menu: FC<Props> = (props) => null;",
      errors: 1,
      name: "reads the props type from the variable's type argument",
      options: max2,
    },
    {
      code: "const useMenu = () => { const onSelect = useCallback(({ a, b, c }) => a, []); };",
      errors: [
        {
          message:
            "無名関数の第 1 引数のプロパティが 3 個あります。上限は 2 個です。関数かオブジェクトを分割してください。",
        },
      ],
      name: "checks callbacks inside hooks, in Japanese",
      options: [{ locale: "ja", max: 2 }],
    },
    {
      code: "const f = ({ a1, a2, a3, a4, a5, a6, a7, a8 }) => a1;",
      errors: 1,
      name: "allows 7 properties by default",
    },
  ],
  valid: [
    {
      code: "const f = ({ a, b, ...rest }) => rest;",
      name: "does not count the rest element",
      options: max2,
    },
    {
      code: "import type { Props } from './types'; const Menu = (props: Props) => null;",
      name: "counts imported types as 0",
      options: max2,
    },
    {
      code: "const f = ({ a, b, c, d, e, f, g }) => a;",
      name: "allows the default of 7",
    },
    {
      code: "type A = { a: string; b: string }; type B = { c: string }; const f = (x: A | B) => x;",
      name: "counts a union as its largest member",
      options: max2,
    },
    {
      code: "const f = ({ a, b } = { a: 1, b: 2 }, ...rest: { a: 1; b: 2; c: 3 }[]) => {};",
      name: "skips rest parameters and reads defaults",
      options: max2,
    },
  ],
});
