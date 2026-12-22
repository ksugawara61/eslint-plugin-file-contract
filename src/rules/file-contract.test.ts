import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll } from "vitest";
import { runRuleTests } from "../test-utils/rule-tester.ts";
import { fileContract } from "./file-contract.ts";

type Json = boolean | Json[] | number | string | { [key: string]: Json };

const contract: Json = {
  declarations: ["function", "type"],
  exports: [{ kind: "function", name: "use*" }, { kind: "type" }],
  imports: [
    { from: "react" },
    { from: "@curio/ui", names: ["use*"] },
    { from: "./graphqls/*", typeOnly: true },
    { from: "@/libs/**" },
  ],
  role: "service.ts",
  sideEffects: ["WebBrowser.maybeCompleteAuthSession"],
};

const options: Json[] = [contract];

const asConstOptions: Json[] = [
  {
    declarations: ["constant"],
    exports: [
      {
        asConst: true,
        kind: "constant",
        name: "*Routes",
        satisfies: ["Record<string, Route>"],
      },
      { asConst: true, kind: "constant", name: "*Keys" },
      { kind: "constant", name: "*Mocks" },
    ],
    role: "constants.ts",
  },
];

const componentImportOptions: Json[] = [
  {
    imports: [{ from: "../**/components/*", not: ["**/*/components/*"] }],
    role: "subfeature index.tsx",
  },
];

const schemaOptions: Json[] = [
  {
    declarations: ["constant", "type"],
    exports: [
      { kind: "constant" },
      { kind: "type", name: "CreateDefaultValuesParams" },
      { definition: "z.infer<typeof *>", kind: "type" },
    ],
    imports: [{ from: "zod" }, { from: "./base" }],
    role: "schema.ts",
  },
];

const transformOptions: Json[] = [
  {
    declarations: ["function", "type"],
    exports: [
      {
        kind: "function",
        name: "transform*",
        params: [
          {
            from: "@/libs/graphql/gql-tada",
            names: ["ResultOf", "VariablesOf", "FragmentOf"],
          },
          { from: "./schema", names: ["*Values"] },
        ],
      },
      { kind: "type" },
    ],
    imports: [{ from: "**", typeOnly: true }],
    role: "transform.ts",
  },
];

const sizeOptions: Json[] = [
  {
    declarations: ["function", "type"],
    exports: [
      {
        kind: "function",
        maxParamProperties: 2,
        maxReturnProperties: 2,
        name: "use*",
      },
      { kind: "function", name: "Menu" },
      { kind: "type" },
    ],
    role: "service.ts",
  },
];

const lineOptions = (extra: { [key: string]: Json }): Json[] => [
  {
    declarations: ["function", "type"],
    exports: [
      { kind: "function", maxLinesPerFunction: 3, name: "use*" },
      { kind: "function", name: "Menu" },
      { kind: "type" },
    ],
    role: "service.ts",
    ...extra,
  },
];

const optionsParamTransformOptions: Json[] = [
  {
    declarations: ["function", "type"],
    exports: [
      {
        kind: "function",
        name: "transform*",
        optionsParam: { maxProperties: 2 },
        params: [{ from: "./datasources/*", names: ["*Data"] }],
      },
      { kind: "type" },
    ],
    imports: [{ from: "**", typeOnly: true }],
    role: "transform.ts",
  },
];

const dataImport = 'import type { PostsData } from "./datasources/posts";';

const returnFunctionsOptions: Json[] = [
  {
    declarations: ["constant", "function", "type"],
    exports: [
      { kind: "function", name: "useService", returnFunctions: ["handle*"] },
    ],
    imports: [{ from: "**" }],
    role: "service.ts",
  },
];

const hookProject = mkdtempSync(join(tmpdir(), "file-contract-hooks-"));

const numberPlaceholder = ["$", "{number}"].join("");

const hookFixtures: Record<string, string> = {
  "src/features/menu/post.ts": `export type Post = { title: string };\nexport type Size = \`${numberPlaceholder}px\`;`,
  "src/features/menu/props.ts":
    'export type { BaseProps as Props } from "./service";',
  "src/features/menu/book-props.ts":
    'import type { BookRow } from "../../models/book/types";\nexport type BookProps = { book: BookRow };',
  "src/features/menu/button-props.ts":
    'import type { ComponentProps } from "react";\nexport type ButtonProps = ComponentProps<"button"> & { title: string };',
  "src/features/menu/service.ts":
    "type Callback = () => void;\nexport type BaseProps = { close: Callback; onOpen: () => void; title: string };",
  "src/shared/cycle-a.ts": 'export { useCycle } from "./cycle-b";',
  "src/shared/cycle-b.ts": 'export { useCycle } from "./cycle-a";',
  "src/shared/index.ts":
    'export { useToggle as useSwitch } from "./use-toggle";',
  "src/shared/use-chain.ts":
    'import { useOpenDrawer } from "./use-open-drawer";\nexport const useChain = () => useOpenDrawer();',
  "src/shared/use-maybe.ts":
    "export function useMaybe(flag: boolean) {\n  if (flag) return null;\n  return () => {};\n}",
  "src/shared/use-open-drawer.ts":
    'import { useNavigation } from "expo-router";\nexport const useOpenDrawer = () => {\n  const navigation = useNavigation();\n  return () => navigation.openDrawer();\n};',
  "src/shared/use-ping.ts":
    'import { usePong } from "./use-pong";\nexport const usePing = () => usePong();',
  "src/shared/use-pong.ts":
    'import { usePing } from "./use-ping";\nexport const usePong = () => usePing();',
  "src/shared/use-profile.ts":
    'export const useProfile = () => ({ name: "curio" });',
  "src/shared/use-toggle.ts":
    'import { useCallback } from "react";\nexport const useToggle = () => {\n  const toggle = useCallback(() => {}, []);\n  return toggle;\n};',
  "tsconfig.json": JSON.stringify({
    compilerOptions: {
      allowImportingTsExtensions: true,
      moduleResolution: "bundler",
      paths: { "@/*": ["./src/*"] },
    },
  }),
};

for (const [path, content] of Object.entries(hookFixtures)) {
  const file = join(hookProject, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

afterAll(() => rmSync(hookProject, { force: true, recursive: true }));

const hookServiceFilename = join(hookProject, "src/features/home/service.ts");

const hookImports = [
  'import { useState } from "react";',
  'import { useRouter } from "expo-router";',
  'import { useSwitch } from "@/shared";',
  'import { useChain } from "@/shared/use-chain";',
  'import { useMaybe } from "@/shared/use-maybe";',
  'import { useOpenDrawer as useDrawer } from "@/shared/use-open-drawer";',
  'import { useProfile } from "../../shared/use-profile";',
].join("\n");

const propFunctionsOptions: Json[] = [
  {
    declarations: ["constant", "function", "type"],
    exports: [
      { kind: "function", propFunctions: ["on*"] },
      { kind: "constant" },
    ],
    imports: [{ from: "**" }],
    role: "index.tsx",
  },
];

const propValuesOptions: Json[] = [
  {
    declarations: ["type"],
    exports: [
      {
        kind: "function",
        propValues: { arrays: true, slots: ["children", "*Element"] },
      },
      { kind: "type", name: "Params", propValues: {} },
    ],
    imports: [{ from: "**" }],
    role: "components",
  },
];

const propTypesOptions: Json[] = [
  {
    declarations: ["type"],
    exports: [
      {
        kind: "function",
        propValues: {
          slots: ["children", "*Element"],
          types: ["FragmentOf<typeof *>"],
        },
      },
    ],
    imports: [{ from: "**" }],
    role: "subfeature",
  },
];

const propNamedOptions: Json[] = [
  {
    declarations: ["type"],
    exports: [
      {
        kind: "function",
        propValues: {
          arrays: true,
          named: {
            "masked*": ["FragmentOf<typeof *>"],
            refetchQueries: ["InternalRefetchQueriesInclude"],
          },
        },
      },
    ],
    imports: [{ from: "**" }],
    role: "subfeature",
  },
];

const propTypesFromOptions = (locale?: string): Json[] => [
  {
    declarations: ["type"],
    exports: [
      {
        kind: "function",
        propValues: {
          arrays: true,
          typesFrom: [
            { from: "../../models/*/types", names: ["*Row"] },
            { from: "@/models/shared" },
          ],
        },
      },
    ],
    imports: [{ from: "**" }],
    ...(locale ? { locale } : {}),
    role: "feature view",
  },
];

const propTypesFromMessage = (name: string, declaredIn = "") =>
  `In feature view, the prop ${name}${declaredIn} of function Item must be string, number, boolean, a literal, a template literal, null, undefined, a type derived from *Row from ../../models/*/types / @/models/shared imported in this file, a union of these, an array of these, or a function taking only these.`;

const unresolvedOptions = (locale?: string): Json[] => [
  {
    declarations: ["type"],
    exports: [
      {
        kind: "function",
        propFunctions: ["on*"],
        propValues: { unresolved: "report" },
      },
      { kind: "type", propValues: { unresolved: "report" } },
    ],
    imports: [{ from: "**" }],
    ...(locale ? { locale } : {}),
    role: "ui",
  },
];

const unresolvedMessage = (type: string, where = "") =>
  `In ui, the props of function Item cannot be checked, because ${type}${where} cannot be followed. Write them in a type alias or an interface in this project.`;

const uiValueMessage = (name: string) =>
  `In ui, the prop ${name} of function Item must be string, number, boolean, a literal, a template literal, null, undefined, a union of these, or a function taking only these.`;

const propTypeMessage = (name: string) =>
  `In subfeature, the prop ${name} of function Item must be string, number, boolean, a literal, a template literal, null, undefined, FragmentOf<typeof *>, a union of these, or a function taking only these. Props named children / *Element may also be ReactNode / ReactElement / JSX.Element.`;

const propValueMessage = (name: string) =>
  `In components, the prop ${name} of function Item must be string, number, boolean, a literal, a template literal, null, undefined, a union of these, an array of these, or a function taking only these. Props named children / *Element may also be ReactNode / ReactElement / JSX.Element.`;

const paramsFunctionsOptions: Json[] = [
  {
    declarations: ["type"],
    exports: [
      { kind: "function", name: "useService" },
      { kind: "type", name: "Params", propFunctions: ["on*"] },
    ],
    imports: [{ from: "**" }],
    role: "service.ts",
  },
];

const paramsFunctionMessage = (name: string) =>
  `In service.ts, the function property ${name} of type Params must be named on*.`;

const propsIndexFilename = join(hookProject, "src/features/menu/index.tsx");

const propFunctionMessage = (component: string, name: string) =>
  `In index.tsx, the function prop ${name} of function ${component} must be named on*.`;

const signatureOptions: Json[] = [
  {
    declarations: ["type"],
    exports: [
      { annotation: ["FC", "FC<Props>"], kind: "function", name: "View" },
      { kind: "function", name: "useService", paramTypes: ["Params"] },
      {
        kind: "function",
        name: "transform*",
        returns: ["*", "*[]", "* | null"],
      },
      {
        kind: "constant",
        name: "*Mocks",
        satisfies: ["Record<string, ComponentProps<typeof *>>"],
      },
      { call: ["defineSpec"], kind: "constant", name: "spec" },
    ],
    role: "feature",
  },
];

const gqlImport =
  'import type { FragmentOf, ResultOf, VariablesOf } from "@/libs/graphql/gql-tada";\nimport type { FormValues } from "./schema";\nimport type { Query, Mutation, Fragment } from "./graphqls/query";';

runRuleTests("file-contract", fileContract, {
  invalid: [
    {
      code: "export const HomeRoutes = { a: {} } satisfies Record<string, Route>;",
      errors: [
        {
          message:
            "In constants.ts, the initializer of constant HomeRoutes must end with `as const` (optionally followed by `satisfies`).",
        },
      ],
      name: "with asConst, reports satisfies initializers without as const",
      options: asConstOptions,
    },
    {
      code: "export const QueryKeys = { a: 1 };",
      errors: [
        {
          message:
            "In constants.ts, the initializer of constant QueryKeys must end with `as const` (optionally followed by `satisfies`).",
        },
      ],
      name: "with asConst, reports initializers without as const",
      options: asConstOptions,
    },
    {
      code: "export const QueryKeys = { a: 1 } as Record<string, number>;",
      errors: 1,
      name: "with asConst, does not take other type assertions as as const",
      options: asConstOptions,
    },
    {
      code: "export const HomeRoutes = { a: {} } as const;",
      errors: [
        {
          message:
            "In constants.ts, the `satisfies` type of the initializer of constant HomeRoutes must be Record<string, Route>.",
        },
      ],
      name: "with asConst and satisfies, reports as const without satisfies",
      options: asConstOptions,
    },
    {
      code: "export const QueryKeys = { a: 1 };",
      errors: [
        {
          message:
            "constants.ts では定数 QueryKeys の初期値に as const を付けてください（後ろに satisfies を続けられます）。",
        },
      ],
      name: "reports missing as const in Japanese",
      options: [{ ...(asConstOptions[0] as object), locale: "ja" }],
    },
    {
      code: [
        hookImports,
        "const useLocal = () => () => {};",
        "export const useService = () => {",
        "  const pressMenu = useDrawer();",
        "  const toggle = useSwitch();",
        "  const chain = useChain();",
        "  const local = useLocal();",
        "  const [isOpen, setIsOpen] = useState(false);",
        "  return { chain, isOpen, local, pressMenu, setIsOpen, toggle, open: useDrawer() };",
        "};",
      ].join("\n"),
      errors: [
        "chain",
        "local",
        "pressMenu",
        "setIsOpen",
        "toggle",
        "open",
      ].map((name) => ({
        message: `In service.ts, the function ${name} in the object returned by function useService must be named handle*.`,
      })),
      filename: hookServiceFilename,
      name: "also checks the results of hooks that return functions and useState setters against returnFunctions",
      options: returnFunctionsOptions,
    },
    {
      code: [
        "const navigate = () => {};",
        "export const useService = () => {",
        "  const press = () => {};",
        "  function open() {}",
        "  const close = useCallback(() => {}, []);",
        "  return {",
        "    close,",
        "    handlePress: press,",
        "    navigate,",
        "    open,",
        "    press,",
        "    submit: async () => {},",
        "    toggle() {},",
        "  };",
        "};",
      ].join("\n"),
      errors: [
        {
          message:
            "In service.ts, the function close in the object returned by function useService must be named handle*.",
        },
        ...["navigate", "open", "press", "submit", "toggle"].map((name) => ({
          message: `In service.ts, the function ${name} in the object returned by function useService must be named handle*.`,
        })),
      ],
      name: "reports functions returned under names that do not match returnFunctions",
      options: returnFunctionsOptions,
    },
    {
      code: [
        "export const useService = () => {",
        "  const handleOpen = () => {};",
        "  return {",
        "    handleOpen,",
        "    selector: { close: () => {}, handleOpen, sheet: { open: handleOpen } },",
        "  };",
        "};",
      ].join("\n"),
      errors: [
        {
          message:
            "In service.ts, the function close in the object returned by function useService must be named handle*.",
        },
        {
          message:
            "In service.ts, the function open in the object returned by function useService must be named handle*.",
        },
      ],
      name: "checks functions in objects nested in the returned object against returnFunctions",
      options: returnFunctionsOptions,
    },
    {
      code: "export const useService = () => ({ press: () => {} });",
      errors: 1,
      name: "also checks functions in an object returned by an expression body against returnFunctions",
      options: returnFunctionsOptions,
    },
    {
      code: [
        'import type { FC } from "react";',
        "type Props = {",
        "  close: () => void;",
        "  onOpen: () => void;",
        "  select(id: string): void;",
        "  press?: (() => void) | undefined;",
        "  title: string;",
        "};",
        "export const Menu: FC<Props> = () => null;",
      ].join("\n"),
      errors: [
        { line: 3, message: propFunctionMessage("Menu", "close") },
        { line: 5, message: propFunctionMessage("Menu", "select") },
        { line: 6, message: propFunctionMessage("Menu", "press") },
      ],
      name: "reports function props whose names do not match propFunctions at the property",
      options: propFunctionsOptions,
    },
    {
      code: [
        'import type { FC } from "react";',
        'import type { BaseProps } from "./service";',
        "type Props = BaseProps;",
        "export const Menu: FC<Props> = () => null;",
      ].join("\n"),
      errors: [
        {
          line: 4,
          message:
            "In index.tsx, the function prop close (declared in service.ts) of function Menu must be named on*.",
        },
      ],
      filename: propsIndexFilename,
      name: "follows props types imported from another file and treats function type aliases as functions",
      options: propFunctionsOptions,
    },
    {
      code: [
        'import type { Props } from "@/features/menu/props";',
        "export const Menu = ({ close }: Partial<Props>) => null;",
      ].join("\n"),
      errors: 1,
      filename: propsIndexFilename,
      name: "follows renamed re-exports and Partial, and also takes props from the first parameter's annotation",
      options: propFunctionsOptions,
    },
    {
      code: [
        "type Base = { close: () => void };",
        "interface Props extends Base { onOpen: () => void; toggle: () => void }",
        "function Menu(props: Props & { submit: () => void }) { return null; }",
        "export { Menu as View };",
      ].join("\n"),
      errors: ["close", "toggle", "submit"].map((name) => ({
        message: propFunctionMessage("View", name),
      })),
      name: "follows interface extends, intersections, function declarations and renamed export { }",
      options: propFunctionsOptions,
    },
    {
      code: [
        "type Props = { close: () => void; open: () => void; onOpen: () => void };",
        'export const Menu = (props: Pick<Props, "close" | "onOpen">) => null;',
      ].join("\n"),
      errors: [{ message: propFunctionMessage("Menu", "close") }],
      name: "checks only the keys picked with Pick",
      options: propFunctionsOptions,
    },
    {
      code: [
        "type Callback = () => void;",
        "export type Params = {",
        "  close: Callback;",
        "  onOpen: () => void;",
        "  posts: string[];",
        "};",
        "export const useService = ({ close }: Params) => close;",
      ].join("\n"),
      errors: [{ line: 3, message: paramsFunctionMessage("close") }],
      name: "with propFunctions on a type, reports its function properties whose names do not match at the property",
      options: paramsFunctionsOptions,
    },
    {
      code: [
        'import type { BaseProps } from "./service";',
        "type Params = BaseProps & { submit(): void };",
        "export type { Params };",
      ].join("\n"),
      errors: [
        { line: 2, message: paramsFunctionMessage("submit") },
        {
          line: 3,
          message:
            "In service.ts, the function property close (declared in service.ts) of type Params must be named on*.",
        },
      ],
      filename: propsIndexFilename,
      name: "propFunctions on a type also follows imported types and types exported with export { }",
      options: paramsFunctionsOptions,
    },
    {
      code: [
        'import type { FC, ReactNode } from "react";',
        "type Post = { title: string };",
        "type Props = {",
        "  post: Post;",
        "  posts: Post[];",
        "  matrix: string[][];",
        "  onPress: (post: Post) => void;",
        "  onSelect(item: { id: string }): void;",
        "  render: ReactNode;",
        "  headerElement: Post;",
        "  style: Record<string, number>;",
        "};",
        "export const Item: FC<Props> = () => null;",
      ].join("\n"),
      errors: [
        "post",
        "posts",
        "matrix",
        "onPress",
        "onSelect",
        "render",
        "headerElement",
        "style",
      ].map((name, index) => ({
        line: index + 4,
        message: propValueMessage(name),
      })),
      name: "reports props whose types do not match propValues at the property",
      options: propValuesOptions,
    },
    {
      code: [
        'import type { FC } from "react";',
        'import type { Post, Size } from "./post";',
        "export const Item: FC<{ post: Post; size: Size }> = () => null;",
      ].join("\n"),
      errors: [{ message: propValueMessage("post") }],
      filename: propsIndexFilename,
      name: "propValues also follows imported type aliases",
      options: propValuesOptions,
    },
    {
      code: [
        'import type { FC, PropsWithChildren } from "react";',
        "type Row = { id: string };",
        "type Props = PropsWithChildren<{",
        "  rows: Row[];",
        "  onSelect: (row: Row) => void;",
        "  title: string;",
        "}>;",
        "export const Item: FC<Props> = () => null;",
      ].join("\n"),
      errors: ["rows", "onSelect"].map((name, index) => ({
        line: index + 4,
        message: propValueMessage(name),
      })),
      filename: propsIndexFilename,
      name: "checks the props inside PropsWithChildren",
      options: propValuesOptions,
    },
    {
      code: [
        'import type * as React from "react";',
        "export const Item = ({ style }: React.PropsWithChildren<{ style: object }>) => null;",
      ].join("\n"),
      errors: [{ line: 2, message: propValueMessage("style") }],
      filename: propsIndexFilename,
      name: "checks the props inside React.PropsWithChildren",
      options: propValuesOptions,
    },
    {
      code: [
        'import type { FC, PropsWithChildren } from "react";',
        "export const Item: FC<PropsWithChildren<{ renderRow: () => string }>> = () => null;",
      ].join("\n"),
      errors: [
        { line: 2, message: uiValueMessage("children") },
        {
          line: 2,
          message:
            "In ui, the function prop renderRow of function Item must be named on*.",
        },
      ],
      filename: propsIndexFilename,
      name: "reports the children of PropsWithChildren when it is not a slot",
      options: unresolvedOptions(),
    },
    {
      code: [
        'import type { ComponentProps, FC } from "react";',
        'type Props = ComponentProps<"button"> & { title: string };',
        "export const Item: FC<Props> = () => null;",
      ].join("\n"),
      errors: [
        { line: 2, message: unresolvedMessage('ComponentProps<"button">') },
      ],
      filename: propsIndexFilename,
      name: "with unresolved: report, reports a part of the props type that cannot be followed",
      options: unresolvedOptions(),
    },
    {
      code: [
        'import type { FC } from "react";',
        'import type { ButtonProps } from "./button-props";',
        "export const Item: FC<ButtonProps> = () => null;",
      ].join("\n"),
      errors: [
        {
          line: 3,
          message: unresolvedMessage(
            'ComponentProps<"button">',
            " (in button-props.ts)",
          ),
        },
      ],
      filename: propsIndexFilename,
      name: "with unresolved: report, names the file of an imported props type that cannot be followed",
      options: unresolvedOptions(),
    },
    {
      code: [
        'import type * as React from "react";',
        "interface Props extends React.HTMLAttributes<HTMLDivElement> { title: string }",
        "export const Item = (props: Props) => null;",
      ].join("\n"),
      errors: [
        {
          line: 2,
          message: unresolvedMessage("React.HTMLAttributes<HTMLDivElement>"),
        },
      ],
      filename: propsIndexFilename,
      name: "with unresolved: report, reports an interface extending a type that cannot be followed",
      options: unresolvedOptions(),
    },
    {
      code: [
        'import type { ComponentProps } from "react";',
        'export type Params = ComponentProps<"input">;',
      ].join("\n"),
      errors: [
        {
          line: 2,
          message:
            'In ui, the properties of type Params cannot be checked, because ComponentProps<"input"> cannot be followed. Write them in a type alias or an interface in this project.',
        },
      ],
      filename: propsIndexFilename,
      name: "with unresolved: report, reports a type entry that cannot be followed",
      options: unresolvedOptions(),
    },
    {
      code: [
        'import type { FC, ReactNode } from "react";',
        "export const Item: FC<Record<string, ReactNode>> = () => null;",
      ].join("\n"),
      errors: [
        {
          line: 2,
          message:
            "ui では Record<string, ReactNode> を辿れないため、関数 Item の props を検査できません。このプロジェクトの型エイリアスか interface に書いてください。",
        },
      ],
      filename: propsIndexFilename,
      name: "reports a props type that cannot be followed in Japanese",
      options: unresolvedOptions("ja"),
    },
    {
      code: "export type Params = { tags: string[] };",
      errors: [
        {
          message:
            "In components, the property tags of type Params must be string, number, boolean, a literal, a template literal, null, undefined, a union of these, or a function taking only these.",
        },
      ],
      name: "reports arrays when propValues has no arrays",
      options: propValuesOptions,
    },
    {
      code: [
        'import type { FC, ReactNode } from "react";',
        'import type { FragmentOf } from "@/libs/graphql/gql-tada";',
        "type Props = {",
        "  maskedBooks: FragmentOf<typeof BookFragment>[];",
        "  book: ResultOf<typeof BookFragment>;",
        "  action: ReactNode;",
        "};",
        "export const Item: FC<Props> = () => null;",
      ].join("\n"),
      errors: ["maskedBooks", "book", "action"].map((name, index) => ({
        line: index + 4,
        message: propTypeMessage(name),
      })),
      filename: propsIndexFilename,
      name: "reports types not in propValues.types and ReactNode props whose names do not match slots",
      options: propTypesOptions,
    },
    {
      code: [
        'import type { FC } from "react";',
        "type Props = {",
        "  book: FragmentOf<typeof BookFragment>;",
        "  maskedQueries: InternalRefetchQueriesInclude;",
        "};",
        "export const Item: FC<Props> = () => null;",
      ].join("\n"),
      errors: [
        {
          line: 3,
          message:
            "In subfeature, the prop book of function Item must be string, number, boolean, a literal, a template literal, null, undefined, a union of these, an array of these, or a function taking only these. Props named masked* may also be FragmentOf<typeof *>. Props named refetchQueries may also be InternalRefetchQueriesInclude.",
        },
        {
          line: 4,
          message:
            "In subfeature, the prop maskedQueries of function Item must be string, number, boolean, a literal, a template literal, null, undefined, FragmentOf<typeof *>, a union of these, an array of these, or a function taking only these. Props named refetchQueries may also be InternalRefetchQueriesInclude.",
        },
      ],
      filename: propsIndexFilename,
      name: "reports types in propValues.named on props whose names do not match the key",
      options: propNamedOptions,
    },
    {
      code: [
        'import type { FC } from "react";',
        "type Props = { book: FragmentOf<typeof BookFragment> };",
        "export const Item: FC<Props> = () => null;",
      ].join("\n"),
      errors: [
        {
          message:
            "subfeature では関数 Item の props の book の型を string / number / boolean・リテラル・テンプレートリテラル・null / undefined と、それらの union・その配列にしてください。関数は引数をその型にしてください。名前が masked* の props は FragmentOf<typeof *> も受け取れます。名前が refetchQueries の props は InternalRefetchQueriesInclude も受け取れます。",
        },
      ],
      filename: propsIndexFilename,
      name: "names the propValues.named keys in Japanese messages",
      options: [{ ...(propNamedOptions[0] as object), locale: "ja" }],
    },
    {
      code: [
        'import type { FC } from "react";',
        'import type { BookList, BookRow } from "../../models/book/types";',
        'import type { BookRow as Other } from "../../shared/types";',
        'import type { BookProps } from "./book-props";',
        "type AuthorRow = { id: string };",
        "type Props = BookProps & {",
        "  list: BookList;",
        "  other: Other;",
        "  author: AuthorRow;",
        "  draft: BookRow & { note: string };",
        "};",
        "export const Item: FC<Props> = () => null;",
      ].join("\n"),
      errors: [
        { line: 7, message: propTypesFromMessage("list") },
        { line: 8, message: propTypesFromMessage("other") },
        { line: 9, message: propTypesFromMessage("author") },
        { line: 10, message: propTypesFromMessage("draft") },
        {
          line: 12,
          message: propTypesFromMessage("book", " (declared in book-props.ts)"),
        },
      ],
      filename: propsIndexFilename,
      name: "reports types that propValues.typesFrom does not allow, handwritten types, and types imported in other files",
      options: propTypesFromOptions(),
    },
    {
      code: [
        'import type { FC } from "react";',
        "type Props = { book: { id: string } };",
        "export const Item: FC<Props> = () => null;",
      ].join("\n"),
      errors: [
        {
          message:
            "feature view では関数 Item の props の book の型を string / number / boolean・リテラル・テンプレートリテラル・null / undefined・このファイルで import した ../../models/*/types の *Row / @/models/shared から作った型 と、それらの union・その配列にしてください。関数は引数をその型にしてください。",
        },
      ],
      filename: propsIndexFilename,
      name: "names the propValues.typesFrom imports in Japanese messages",
      options: propTypesFromOptions("ja"),
    },
    {
      code: "export const View = () => null;",
      errors: [
        {
          message:
            "In feature, the type annotation of function View must be FC / FC<Props>.",
        },
      ],
      name: "with annotation, reports exports without a type annotation",
      options: signatureOptions,
    },
    {
      code: "export const View: FC<Other> = () => null;",
      errors: 1,
      name: "reports type annotations that do not match annotation",
      options: signatureOptions,
    },
    {
      code: "type Params = {};\nexport const useService = (params: Params, extra: string, rest) => null;",
      errors: [
        {
          message:
            "In feature, the type annotation of the 2nd parameter of function useService must be Params.",
        },
        {
          message:
            "In feature, the type annotation of the 3rd parameter of function useService must be Params.",
        },
      ],
      name: "reports parameters that do not match paramTypes and parameters without a type annotation",
      options: signatureOptions,
    },
    {
      code: "export const transformA = (a: string) => ({ a });",
      errors: [
        {
          message:
            "In feature, the return type annotation of function transformA must be * / *[] / * | null.",
        },
      ],
      name: "with returns, reports functions without a return type annotation",
      options: signatureOptions,
    },
    {
      code: "export const transformA = (a: string): { a: string } => ({ a });",
      errors: 1,
      name: "reports return type annotations that do not match returns",
      options: signatureOptions,
    },
    {
      code: "export const HomeMocks = { Default: {} } as const;",
      errors: [
        {
          message:
            "In feature, the `satisfies` type of the initializer of constant HomeMocks must be Record<string, ComponentProps<typeof *>>.",
        },
      ],
      name: "with satisfies, reports initializers without satisfies",
      options: signatureOptions,
    },
    {
      code: 'export const spec = createSpec("home", {});',
      errors: [
        {
          message:
            "In feature, the function called by the initializer of constant spec must be defineSpec.",
        },
      ],
      name: "reports calls to functions that do not match call",
      options: signatureOptions,
    },
    {
      code: 'import { Button, useToast } from "@curio/ui";',
      errors: [
        {
          message:
            'service.ts cannot import Button from "@curio/ui". Allowed value imports: use*.',
        },
      ],
      name: "reports value imports of names not in the allowlist from a module with names",
      options,
    },
    {
      code: 'import Ui from "@curio/ui";',
      errors: 1,
      name: "checks a default import from a module with names under the name default",
      options,
    },
    {
      code: 'export { Button } from "@curio/ui";',
      errors: 2,
      name: "also checks names when re-exporting values from a module with names",
      options,
    },
    {
      code: 'import { Card } from "../../../book-list/components/card";',
      errors: [
        {
          message:
            'subfeature index.tsx cannot import "../../../book-list/components/card". Allowed imports: ../**/components/* (except **/*/components/*).',
        },
      ],
      name: "reports imports that match from but also match not",
      options: componentImportOptions,
    },
    {
      code: 'import { Card } from "../../../../../popup/components/card";',
      errors: 1,
      name: "* in not matches a name and reports reaching into another feature at any depth",
      options: componentImportOptions,
    },
    {
      code: 'import useSWR from "swr";',
      errors: [
        {
          message:
            'service.ts cannot import "swr". Allowed imports: react, @curio/ui (values use* only), ./graphqls/* (types only), @/libs/**.',
        },
      ],
      name: "reports imports of modules not in the allowlist, with the allowlist",
      options,
    },
    {
      code: 'import { useState } from "react-native-foo";',
      errors: 1,
      name: "an exact pattern does not match as a prefix",
      options,
    },
    {
      code: 'import { Query } from "./graphqls/foo/bar";',
      errors: 1,
      name: "* does not cross /",
      options,
    },
    {
      code: 'import { Query } from "./graphqls/foo";',
      errors: [
        {
          message:
            'service.ts can only import types from "./graphqls/foo". Use `import type`.',
        },
      ],
      name: "reports value imports from a module allowed for types only",
      options,
    },
    {
      code: 'import { type Query, Mutation } from "./graphqls/foo";',
      errors: 1,
      name: "treats an import mixing types and values as a value import",
      options,
    },
    {
      code: 'import "./graphqls/foo";',
      errors: 1,
      name: "treats a side-effect import as a value import",
      options,
    },
    {
      code: "export const handleFoo = () => {};",
      errors: [
        {
          message:
            "service.ts cannot export function handleFoo. Allowed exports: function use*, type.",
        },
      ],
      name: "reports exports whose names are not in the allowlist",
      options,
    },
    {
      code: "export const useFoo = 1;",
      errors: 1,
      name: "reports exports with a matching name but a different kind",
      options,
    },
    {
      code: "const foo = () => {}; export { foo };",
      errors: 1,
      name: "also checks declarations exported later with export { }",
      options,
    },
    {
      code: 'export { useFoo } from "./use-foo";',
      errors: 2,
      name: "checks both the source and the kind of value re-exports",
      options,
    },
    {
      code: 'export type { Foo } from "./types";',
      errors: 1,
      name: "also checks the source of type re-exports",
      options,
    },
    {
      code: "const LIMIT = 10;",
      errors: [
        {
          message:
            "service.ts cannot declare constant LIMIT. Allowed declarations: function, type.",
        },
      ],
      name: "reports top-level declarations of kinds that are not allowed",
      options,
    },
    {
      code: "let count = 0;",
      errors: [
        {
          message:
            "This statement is not allowed at the top level of service.ts. Allowed statements: import, export, function, type, WebBrowser.maybeCompleteAuthSession().",
        },
      ],
      name: "reports let as an unclassified statement",
      options,
    },
    {
      code: "class Foo {}",
      errors: 1,
      name: "reports class as an unclassified statement",
      options,
    },
    {
      code: "export default () => {};",
      errors: 1,
      name: "reports default exports",
      options,
    },
    {
      code: "export default { title: 'Foo' };",
      errors: [
        {
          message:
            "This statement is not allowed at the top level of stories.tsx. Allowed statements: import, export, export default (identifier only), constant.",
        },
      ],
      name: "reports default exports of non-identifiers even with defaultExport",
      options: [
        {
          declarations: ["constant"],
          defaultExport: true,
          role: "stories.tsx",
        },
      ],
    },
    {
      code: 'export * from "react";',
      errors: 1,
      name: "reports export *",
      options,
    },
    {
      code: "init();",
      errors: 1,
      name: "reports top-level calls not in the allowlist",
      options,
    },
    {
      code: "init().then(start);",
      errors: 1,
      name: "reports method chains that start with a call not in the allowlist",
      options,
    },
    {
      code: "WebBrowser.maybeCompleteAuthSession;",
      errors: 1,
      name: "reports expression statements that are not calls",
      options,
    },
    {
      code: 'import { a } from "x";',
      errors: [
        {
          message: 'service.ts cannot import "x". Allowed imports: none.',
        },
      ],
      name: "allows nothing when the allowlists are omitted",
      options: [{ role: "service.ts" }],
    },
    {
      code: "export type FormValues = { name: string };",
      errors: [
        {
          message:
            "schema.ts cannot export type FormValues. Allowed exports: constant, type CreateDefaultValuesParams, type (defined as z.infer<typeof *> only).",
        },
      ],
      name: "for types restricted by definition, reports type aliases whose definitions do not match",
      options: schemaOptions,
    },
    {
      code: "interface FormValues { name: string }\nexport type { FormValues };",
      errors: 1,
      name: "does not treat interfaces as types restricted by definition",
      options: schemaOptions,
    },
    {
      code: 'import type { z } from "zod";\nconst schema = 1;\nexport type FormValues = z.input<typeof schema>;',
      errors: 1,
      name: "reports definitions other than z.infer",
      options: schemaOptions,
    },
    {
      code: 'import type { z } from "zod";\nconst schema = 1;\nexport type Name = z.infer<typeof schema>["name"];',
      errors: 1,
      name: "a definition glob does not match as a prefix",
      options: schemaOptions,
    },
    {
      code: 'import type { z } from "zod";\nconst schema = 1;\nexport type FormValues = z.infer<typeof schema> & Pick<Other, "a">;',
      errors: 1,
      name: "* in a definition glob matches only identifiers, not definitions intersected with handwritten types",
      options: schemaOptions,
    },
    {
      code: 'import { type FormValues } from "./base";\nexport { type FormValues };',
      errors: 1,
      name: "reports re-exporting an imported type as is, because its definition cannot be checked",
      options: schemaOptions,
    },
    {
      code: 'export type { FormValues } from "./base";',
      errors: 1,
      name: "reports type re-exports, because their definitions cannot be checked",
      options: schemaOptions,
    },
    {
      code: "export const transformIdToLabel = (id: string) => id;",
      errors: [
        {
          message:
            "In transform.ts, the 1st parameter of function transformIdToLabel cannot take this type. Derive parameter types from ResultOf / VariablesOf / FragmentOf from @/libs/graphql/gql-tada, *Values from ./schema.",
        },
      ],
      name: "reports parameters of primitive types",
      options: transformOptions,
    },
    {
      code: `${
        gqlImport
      }\nexport const transformFormValuesToInput = (id: string, values: FormValues) => ({ id, values });`,
      errors: 1,
      name: "reports primitive parameters even alongside a data source parameter",
      options: transformOptions,
    },
    {
      code: "type Article = { title: string };\nexport const transformArticleToTitle = (article: Article) => article.title;",
      errors: 1,
      name: "reports handwritten type aliases as parameters",
      options: transformOptions,
    },
    {
      code: "export const transformValueToLabel = (value) => value;",
      errors: 1,
      name: "reports parameters without a type annotation",
      options: transformOptions,
    },
    {
      code: 'import type { Post } from "@/libs/posts";\nexport const transformPostsToTitles = (posts: readonly Post[]) => posts;',
      errors: 1,
      name: "reports parameters typed from modules not in the allowlist",
      options: transformOptions,
    },
    {
      code: 'import type { CreateDefaultValuesParams } from "./schema";\nexport const transformParamsToValues = (params: CreateDefaultValuesParams) => params;',
      errors: 1,
      name: "reports types whose names do not match even from an allowed module",
      options: transformOptions,
    },
    {
      code: "type Searchable = { title: string };\nexport const transformItemsToResults = <T extends Searchable>(items: T[], query: string) => items;",
      errors: 2,
      name: "checks type parameters by their constraints and reports handwritten constraints",
      options: transformOptions,
    },
    {
      code: "export const transformItemsToResults = <T,>(items: T[]) => items;",
      errors: 1,
      name: "reports type parameters without constraints",
      options: transformOptions,
    },
    {
      code: `${
        gqlImport
      }\nexport const transformFormValuesToInput = (values: Omit<FormValues, "lat"> & { lat: number }) => values;`,
      errors: 1,
      name: "reports data source types intersected with handwritten types",
      options: transformOptions,
    },
    {
      code: "export const transformNothingToValue = (value: null | undefined) => value;",
      errors: 1,
      name: "reports types that are only null and undefined",
      options: transformOptions,
    },
    {
      code: "export function transformIdToLabel(id: string) { return id; }",
      errors: 1,
      name: "also checks parameters of function declarations",
      options: transformOptions,
    },
    {
      code: "const transformIdToLabel = (id: string) => id;\nexport { transformIdToLabel };",
      errors: 1,
      name: "also checks parameters of functions exported later with export { }",
      options: transformOptions,
    },
    {
      code: "type A = B;\ntype B = A;\nexport const transformAToB = (value: A) => value;",
      errors: 1,
      name: "reports circular type aliases",
      options: transformOptions,
    },
    {
      code: 'import type { Other as FormValues } from "./schema";\nexport const transformFormValuesToInput = (values: FormValues) => values;',
      errors: 1,
      name: "reports types imported under another name when the original name does not match",
      options: transformOptions,
    },
    {
      code: `${dataImport}\nexport const transformPostsToFiltered = (posts: PostsData, options: { a: string; b: number; c: boolean }) => posts;`,
      errors: [
        {
          message:
            "In transform.ts, the options object (2nd parameter) of function transformPostsToFiltered must have at most 2 properties.",
        },
      ],
      name: "reports options with more properties than the limit",
      options: optionsParamTransformOptions,
    },
    {
      code: `${dataImport}\nexport const transformPostsToFiltered = (posts: PostsData, options: { tags: string[]; post: PostsData }) => posts;`,
      errors: [
        {
          message:
            "In transform.ts, property tags of the options object (2nd parameter) of function transformPostsToFiltered must be string, number, boolean, a literal, null or undefined, or a union of these.",
        },
        {
          message:
            "In transform.ts, property post of the options object (2nd parameter) of function transformPostsToFiltered must be string, number, boolean, a literal, null or undefined, or a union of these.",
        },
      ],
      name: "reports options properties typed as arrays or types from other modules",
      options: optionsParamTransformOptions,
    },
    {
      code: `${dataImport}\nexport const transformPostsToFiltered = (posts: PostsData, options: { onSelect: () => void }) => posts;`,
      errors: 1,
      name: "reports options properties typed as functions",
      options: optionsParamTransformOptions,
    },
    {
      code: `${dataImport}\nexport const transformPostsToFiltered = (posts: PostsData, options: { nested: { tag: string } }) => posts;`,
      errors: 1,
      name: "reports options properties typed as nested object types",
      options: optionsParamTransformOptions,
    },
    {
      code: `${dataImport}\nexport const transformPostsToFiltered = (posts: PostsData, tag: string) => posts;`,
      errors: [
        {
          message:
            "In transform.ts, the options object (2nd parameter) of function transformPostsToFiltered must be an object type with only properties.",
        },
      ],
      name: "reports a non-object type even in the options position",
      options: optionsParamTransformOptions,
    },
    {
      code: `${dataImport}\nexport const transformPostsToFiltered = (posts: PostsData, options: { [key: string]: string }) => posts;`,
      errors: 1,
      name: "reports index signatures in options",
      options: optionsParamTransformOptions,
    },
    {
      code: "export const transformTagToLabel = (options: { tag: string }) => options.tag;",
      errors: [
        {
          message:
            "In transform.ts, the 1st parameter of function transformTagToLabel cannot take this type. Derive parameter types from *Data from ./datasources/*. Only the last parameter, from the 2nd on, may instead be an options object with up to 2 properties of primitive types.",
        },
      ],
      name: "the first parameter alone cannot be options",
      options: optionsParamTransformOptions,
    },
    {
      code: `${dataImport}\nexport const transformPostsToFiltered = (posts: PostsData, a: { tag: string }, b: { tag: string }) => posts;`,
      errors: 1,
      name: "only the last parameter can be options",
      options: optionsParamTransformOptions,
    },
    {
      code: `${dataImport}\nexport const transformPostsToFiltered = (posts: PostsData, options: { tag: string }) => posts;`,
      errors: 1,
      name: "a contract without optionsParam does not accept options",
      options: [
        {
          exports: [
            {
              kind: "function",
              name: "transform*",
              params: [{ from: "./datasources/*", names: ["*Data"] }],
            },
          ],
          imports: [{ from: "**", typeOnly: true }],
          role: "transform.ts",
        },
      ],
    },
    {
      code: "export const useMenu = ({ a, b, c }: { a: string; b: string; c: string }) => a;",
      errors: [
        {
          message:
            "In service.ts, the 1st parameter of function useMenu has 3 properties, but at most 2 are allowed. Split the function or the object.",
        },
      ],
      name: "limits the properties of an exported function's object parameter",
      options: sizeOptions,
    },
    {
      code: "type Result = { a: string; b: string; c: string };\nexport function useMenu(): Result { const [a, setA] = useState(0); return { a, setA, ...rest }; }",
      errors: [
        {
          message:
            "In service.ts, function useMenu returns an object with 3 properties, but at most 2 are allowed. Split the function or the object.",
        },
        {
          message:
            "In service.ts, function useMenu returns an object with 3 properties, but at most 2 are allowed. Split the function or the object.",
        },
      ],
      name: "limits the return type and the returned object of an exported function",
      options: sizeOptions,
    },
    {
      code: "export const useMenu = () => { return { a: 1, calendar: { b: 2, c: 3 } }; };",
      errors: [
        {
          message:
            "In service.ts, function useMenu returns an object with 3 properties, but at most 2 are allowed. Split the function or the object.",
        },
      ],
      name: "counts the properties of objects nested in the returned object",
      options: sizeOptions,
    },
    {
      code: "export const useMenu = () => ({ a: 1, b: 2, c: 3 });",
      errors: [
        {
          message:
            "service.ts では関数 useMenu が返すオブジェクトのプロパティが 3 個あります。上限は 2 個です。関数かオブジェクトを分割してください。",
        },
      ],
      name: "limits an arrow function's expression body, in Japanese",
      options: [{ ...(sizeOptions[0] as object), locale: "ja" }],
    },
    {
      code: "type A = string;\ntype B = string;\ntype C = string;\ntype D = string;",
      errors: [
        {
          line: 4,
          message:
            "In service.ts, the file has 4 lines, but at most 3 are allowed. Split the file.",
        },
      ],
      name: "limits the lines of the file from the first line over the limit",
      options: lineOptions({ maxLines: 3 }),
    },
    {
      code: "// a\ntype A = string;\n\ntype B = string;\n/* b */ type C = string;",
      errors: [
        {
          line: 5,
          message:
            "service.ts のファイルが 3 行あります。上限は 2 行です。ファイルを分割してください。",
        },
      ],
      name: "skips blank and comment-only lines, but not lines with code after a comment, in Japanese",
      options: lineOptions({
        locale: "ja",
        maxLines: { max: 2, skipBlankLines: true, skipComments: true },
      }),
    },
    {
      code: "export const useMenu = () => {\n  const a = 1;\n  return a;\n};",
      errors: [
        {
          line: 1,
          message:
            "In service.ts, function useMenu has 4 lines, but at most 3 are allowed. Split the function.",
        },
      ],
      name: "limits the lines of an exported function",
      options: lineOptions({}),
    },
    {
      code: "const helper = () => {\n  return 1;\n};\nexport const useMenu = () => {\n  const select = useCallback(() => {\n    return 1;\n  }, []);\n  return select;\n};",
      errors: [
        {
          line: 1,
          message:
            "In service.ts, function helper has 3 lines, but at most 2 are allowed. Split the function.",
        },
        {
          line: 5,
          message:
            "In service.ts, an anonymous function has 3 lines, but at most 2 are allowed. Split the function.",
        },
      ],
      name: "limits every function in the file with the contract's maxLinesPerFunction, except exports whose entry sets a limit",
      options: [
        {
          declarations: ["function"],
          exports: [{ kind: "function", maxLinesPerFunction: 6 }],
          maxLinesPerFunction: 2,
          role: "service.ts",
        },
      ],
    },
    {
      code: "export const Menu = () => {\n  return 1;\n};",
      errors: [
        {
          message:
            "service.ts では関数 Menu が 3 行あります。上限は 2 行です。関数を分割してください。",
        },
      ],
      name: "limits exports whose entry leaves the lines open with the contract's limit, in Japanese",
      options: lineOptions({ locale: "ja", maxLinesPerFunction: 2 }),
    },
  ],
  valid: [
    {
      code: [
        'import type { FC, PropsWithChildren } from "react";',
        "type Props = PropsWithChildren<{ title: string; onPress: () => void }>;",
        "export const Item: FC<Props> = () => null;",
      ].join("\n"),
      filename: propsIndexFilename,
      name: "allows the children of PropsWithChildren when it is a slot",
      options: propValuesOptions,
    },
    {
      code: [
        'import type { FC, PropsWithChildren } from "react";',
        "type Props = PropsWithChildren<{ title: string; children: string }>;",
        "export const Item: FC<Props> = () => null;",
      ].join("\n"),
      filename: propsIndexFilename,
      name: "checks children declared inside PropsWithChildren as declared",
      options: unresolvedOptions(),
    },
    {
      code: [
        'import type { ComponentProps, FC } from "react";',
        'export const Item: FC<ComponentProps<"button">> = () => null;',
      ].join("\n"),
      filename: propsIndexFilename,
      name: "does not report a props type that cannot be followed without unresolved: report",
      options: propValuesOptions,
    },
    {
      code: [
        "export const HomeRoutes = { a: {} } as const satisfies Record<string, Route>;",
        "export const QueryKeys = ['a', 'b'] as const;",
        "export const HomeMocks = { a: 1 };",
      ].join("\n"),
      name: "with asConst, does not report as const initializers, with or without satisfies",
      options: asConstOptions,
    },
    {
      code: "type A = string;\ntype B = string;\ntype C = string;\n",
      name: "does not count the empty line after the final line break",
      options: lineOptions({ maxLines: 3 }),
    },
    {
      code: "export function useMenu() {\n\n  // a\n  return 1;\n\n}",
      name: "skips blank and comment-only lines in a function",
      options: [
        {
          exports: [
            {
              kind: "function",
              maxLinesPerFunction: {
                max: 3,
                skipBlankLines: true,
                skipComments: true,
              },
            },
          ],
          role: "service.ts",
        },
      ],
    },
    {
      code: "const helper = () => {\n  const a = 1;\n  return a;\n};\nexport const Menu = () => {\n  const a = 1;\n  return a;\n};",
      name: "does not limit functions that are not exported, or exports whose entry leaves the lines open",
      options: lineOptions({}),
    },
    {
      code: "export const useMenu = () => { const select = useCallback(() => ({ a: 1, b: 2, c: 3 }), []); return { select }; };",
      name: "does not limit functions nested in an exported function",
      options: sizeOptions,
    },
    {
      code: "export const Menu = ({ a, b, c }: { a: string; b: string; c: string }) => ({ a, b, c });",
      name: "does not limit an export whose entry leaves the size open",
      options: sizeOptions,
    },
    {
      code: "const helper = ({ a, b, c }: { a: string; b: string; c: string }) => ({ a, b, c });\nexport const useMenu = () => helper;",
      name: "does not limit functions that are not exported",
      options: sizeOptions,
    },
    {
      code: [
        'import { Card } from "../../components/card";',
        'import { Sheet } from "../../../../components/sheet";',
      ].join("\n"),
      name: "a leading * in not does not match .., so importing a parent feature's components is not reported",
      options: componentImportOptions,
    },
    {
      code: [
        'import type { FC, ReactNode } from "react";',
        'import type { FragmentOf } from "@/libs/graphql/gql-tada";',
        "type Props = {",
        "  maskedBook: FragmentOf<typeof BookFragment>;",
        "  maskedItem?: FragmentOf<typeof BookListItemFragment> | null;",
        "  onSelect: (maskedBook: FragmentOf<typeof BookFragment>) => void;",
        "  children: ReactNode;",
        "  id: string;",
        "};",
        "export const Item: FC<Props> = () => null;",
      ].join("\n"),
      filename: propsIndexFilename,
      name: "does not report props whose types match propValues.types",
      options: propTypesOptions,
    },
    {
      code: [
        'import type { FC } from "react";',
        "type Props = {",
        "  maskedBook: FragmentOf<typeof BookFragment>;",
        "  maskedBooks?: FragmentOf<typeof BookFragment>[] | null;",
        "  refetchQueries: InternalRefetchQueriesInclude;",
        "  id: string;",
        "};",
        "export const Item: FC<Props> = () => null;",
      ].join("\n"),
      filename: propsIndexFilename,
      name: "does not report props whose names match a propValues.named key and whose types match its patterns",
      options: propNamedOptions,
    },
    {
      code: [
        'import type { FC } from "react";',
        'import type { BookRow, AuthorRow as Writer } from "../../models/book/types";',
        'import type { Tag } from "@/models/shared";',
        "type Row = BookRow;",
        "type Props = {",
        "  books: BookRow[];",
        "  rows: readonly Row[];",
        "  writer?: Writer | null;",
        "  tag: Tag;",
        '  title: BookRow["title"];',
        '  summary: Pick<BookRow, "id" | "title">;',
        "  draft: Partial<BookRow> & Tag;",
        "  onSelect: (book: BookRow) => void;",
        "};",
        "export const Item: FC<Props> = () => null;",
      ].join("\n"),
      filename: propsIndexFilename,
      name: "does not report props whose types are derived from imports matching propValues.typesFrom",
      options: propTypesFromOptions(),
    },
    {
      code: [
        'import type { FC, ReactElement, ReactNode } from "react";',
        'import type { Size } from "@/features/menu/post";',
        'type Variant = "primary" | "secondary";',
        "type Props = {",
        "  children?: ReactNode;",
        "  rightElement: ReactElement | null;",
        "  iconElement?: JSX.Element;",
        "  count: number;",
        "  label: string;",
        "  isActive?: boolean;",
        "  variant: Variant;",
        "  size: Size;",
        `  width: \`${numberPlaceholder}%\`;`,
        "  tags: readonly string[];",
        "  ids: Array<number>;",
        "  empty: null;",
        "  onPress: () => void;",
        "  onSelect(id: string, index: number): void;",
        "  onChange?: (value: Variant) => void;",
        "};",
        "export const Item: FC<Props> = () => null;",
      ].join("\n"),
      filename: propsIndexFilename,
      name: "does not report primitives, literals, template literals, their arrays, functions taking primitives, or slot props",
      options: propValuesOptions,
    },
    {
      code: [
        "export type Params = {",
        "  onClose: () => void;",
        "  onSelect?(id: string): void;",
        "  posts: string[];",
        "};",
        "export const useService = ({ onClose }: Params) => onClose;",
      ].join("\n"),
      name: "does not report function properties of a type that match propFunctions",
      options: paramsFunctionsOptions,
    },
    {
      code: [
        'import type { ComponentProps, FC } from "react";',
        'import type { Button } from "@curio/ui";',
        'import type { BaseProps } from "./service";',
        'type Props = Omit<BaseProps, "close"> & {',
        "  onPress?: () => void;",
        "  onSelect(id: string): void;",
        "  renderItem: string;",
        "  button: ComponentProps<typeof Button>;",
        "};",
        "export const Menu: FC<Props> = () => null;",
        "export const Empty: FC = () => null;",
        "export const LIMIT = 3;",
      ].join("\n"),
      filename: propsIndexFilename,
      name: "does not report functions matching propFunctions, non-function props, keys removed with Omit, or node_modules types",
      options: propFunctionsOptions,
    },
    {
      code: [
        'import { useCycle } from "@/shared/cycle-a";',
        'import { usePing } from "@/shared/use-ping";',
        "export const useService = () => {",
        "  const cycle = useCycle();",
        "  const ping = usePing();",
        "  return { cycle, ping };",
        "};",
      ].join("\n"),
      filename: hookServiceFilename,
      name: "treats hooks in circular re-exports and mutually calling hooks as not returning functions",
      options: returnFunctionsOptions,
    },
    {
      code: [
        hookImports,
        "export const useService = () => {",
        "  const profile = useProfile();",
        "  const router = useRouter();",
        "  const maybe = useMaybe(true);",
        "  const [state] = useState(0);",
        "  const handlePressMenu = useDrawer();",
        "  return { handlePressMenu, maybe, profile, router, state };",
        "};",
      ].join("\n"),
      filename: hookServiceFilename,
      name: "does not report the results of hooks that return no function, node_modules hooks, or hooks that may return non-functions",
      options: returnFunctionsOptions,
    },
    {
      code: [
        "const LIMIT = 3;",
        "export const useService = () => {",
        "  const handlePress = () => {};",
        "  const items = [1, 2].map((item) => item * LIMIT);",
        "  const nested = () => ({ press: () => {} });",
        "  return {",
        "    handlePress,",
        "    handleSelect: (id: string) => id,",
        "    items,",
        "    limit: LIMIT,",
        "    nested: nested().press,",
        "  };",
        "};",
      ].join("\n"),
      name: "does not report functions matching returnFunctions or values that are not functions",
      options: returnFunctionsOptions,
    },
    {
      code: `${dataImport}\nexport const transformPostsToFiltered = (posts: PostsData, options: { selectedTag: string | null; limit?: number }) => posts;`,
      name: "options may have up to the limit of properties typed as unions of primitives and null",
      options: optionsParamTransformOptions,
    },
    {
      code: `${dataImport}\ntype SortKey = "date" | "title";
type Options = { order: SortKey; reverse: boolean };
export const transformPostsToSorted = (posts: PostsData, { order, reverse }: Options) => posts;`,
      name: "options may also use same-file type aliases and unions of literals",
      options: optionsParamTransformOptions,
    },
    {
      code: `${dataImport}\nexport const transformPostsToFiltered = (posts: PostsData, other: PostsData) => posts;`,
      name: "does not check the last parameter as options when it is a data source type",
      options: optionsParamTransformOptions,
    },
    {
      code: [
        "type Params = {};",
        "export const View: FC<Props> = () => null;",
        "export const useService = ({ a }: Params, b: Params = {}) => null;",
        "export const transformA = (a: string): Item[] => [];",
        "export const transformB = (a: string): Item | null => null;",
        "export const HomeMocks = {\n  Default: {},\n} as const satisfies Record<\n  string,\n  ComponentProps<typeof Home>\n>;",
        'export const spec = defineSpec("home", {});',
      ].join("\n"),
      name: "does not report exports whose annotations, parameters, returns, satisfies and initializer calls match the patterns",
      options: signatureOptions,
    },
    {
      code: "const useService = (a: string) => null;\nexport { useService };",
      name: "checks declarations exported with export { } by their declared parameters",
      options: [
        {
          declarations: ["function"],
          exports: [{ kind: "function", paramTypes: ["string"] }],
          role: "feature",
        },
      ],
    },
    {
      code: "export const useService = (a: number) => null;",
      name: "does not check an aspect that one of the matching entries leaves open",
      options: [
        {
          exports: [
            { kind: "function", paramTypes: ["string"] },
            { kind: "function", name: "use*" },
          ],
          role: "feature",
        },
      ],
    },
    {
      code: "const meta = { title: 'Foo' };\nexport default meta;",
      name: "allows default exports of identifiers with defaultExport",
      options: [
        {
          declarations: ["constant"],
          defaultExport: true,
          role: "stories.tsx",
        },
      ],
    },
    {
      code: 'import { type ButtonProps, useToast } from "@curio/ui";\nimport type { Button } from "@curio/ui";',
      name: "allows type imports under any name even from a module with names",
      options,
    },
    {
      code: [
        'import { useState } from "react";',
        'import type { Query } from "./graphqls/foo";',
        'import { type Mutation } from "./graphqls/bar";',
        'import { formatDate } from "@/libs/date/format";',
        "type Props = { id: string };",
        "interface State { id: string }",
        "const toLabel = (id: string) => id;",
        "function helper() {}",
        "export type Result = Props;",
        "export const useService = () => useState(toLabel(''));",
        "export type { State };",
      ].join("\n"),
      name: "does not report files that follow the allowlists",
      options,
    },
    {
      code: 'import * as WebBrowser from "@/libs/web-browser";\nWebBrowser.maybeCompleteAuthSession();',
      name: "does not report allowed side-effect calls",
      options,
    },
    {
      code: 'import * as WebBrowser from "@/libs/web-browser";\nWebBrowser.maybeCompleteAuthSession().then(done).catch(fail);',
      name: "does not report method chains that start with an allowed side-effect call",
      options,
    },
    {
      code: 'import useSWR from "swr"; let a = 1; class A {}',
      name: "does nothing without options",
    },
    {
      code: [
        'import { z } from "zod";',
        "export const schema = z.object({ name: z.string() });",
        "export type FormValues = z.infer<typeof schema>;",
        "type ItemValues = z.infer<",
        "  typeof schema",
        ">;",
        "export { type ItemValues };",
        "export type CreateDefaultValuesParams = { name: string };",
      ].join("\n"),
      name: "does not report types whose definitions match the glob or types allowed by name",
      options: schemaOptions,
    },
    {
      code: [
        gqlImport,
        "export const transformQueryToFormValues = (data: ResultOf<typeof Query>) => data;",
        "export const transformQueryToItems = (data: ResultOf<typeof Query> | null | undefined) => data;",
        "export const transformFragmentsToItems = (items: readonly FragmentOf<typeof Fragment>[]) => items;",
        'export const transformVariablesToKey = (input: VariablesOf<typeof Mutation>["input"]) => input;',
        'type Restaurant = NonNullable<ResultOf<typeof Query>["restaurant"]>;',
        "export const transformRestaurantToName = ({ name }: Restaurant) => name;",
        'type Day = FormValues["days"][number];',
        "export const transformDaysToDates = (days: Day[]) => days;",
        'export const transformItemsToResults = <T extends ResultOf<typeof Query>["items"][number]>(items: T[]) => items;',
        'export function transformFormValuesToInput(values: Pick<FormValues, "title">) { return values; }',
      ].join("\n"),
      name: "does not report parameters derived from gql.tada and schema types",
      options: transformOptions,
    },
    {
      code: [
        gqlImport,
        'type Nested = NonNullable<NonNullable<ResultOf<typeof Query>["a"]>["b"]>;',
        "export const transformNestedToValue = (value: Nested) => value;",
      ].join("\n"),
      name: "checks nested built-in type functions by their contents",
      options: transformOptions,
    },
    {
      code: [
        gqlImport,
        "export const transformFormValuesToInput = (values: FormValues = {}) => values;",
      ].join("\n"),
      name: "also checks parameters with default values by their type annotations",
      options: transformOptions,
    },
    {
      code: [
        'import type { FormValues as BookFormValues } from "./schema";',
        "export const transformFormValuesToInput = (values: BookFormValues) => values;",
      ].join("\n"),
      name: "matches types imported under another name by their original name",
      options: transformOptions,
    },

    {
      code: "export const transformIdToLabel = (id: string) => id;",
      name: "does not check parameters of functions that also match an entry without params",
      options: [
        {
          exports: [
            {
              kind: "function",
              name: "transform*",
              params: [{ from: "./schema" }],
            },
            { kind: "function" },
          ],
          role: "transform.ts",
        },
      ],
    },
  ],
});
