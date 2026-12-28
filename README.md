# eslint-plugin-file-contract

Give every file in your project a **role**, and declare per role an allowlist of what the file may contain.
Anything not on the allowlist is reported.

Most lint rules forbid one thing at a time.
`file-contract` works the other way around: a role's config lists everything a file **may** import, export and declare.
So you can read a file's contract straight from the config.
Every report also prints the allowlist, so a human, or a coding agent, can fix the code from the message alone.

The plugin works with both [oxlint](https://oxc.rs/docs/guide/usage/linter/js-plugins) (as a JS plugin) and [ESLint](https://eslint.org/) (flat config).

```text
src/features/menu/service.ts
  2:1  error  feature service.ts cannot import "swr". Allowed imports: react, @/libs/**.  file-contract/file-contract
```

It has six rules:

| Rule                                              | What it allows                                                                                                                                            |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`file-contract`](#file-contract)                 | What a file may contain: imports, exports, top-level declarations and side effects. It can also restrict exported signatures, props and returned objects. |
| [`allowed-files`](#allowed-files)                 | Which files may exist under a directory                                                                                                                   |
| [`files-per-directory`](#files-per-directory)     | How many files of each kind one directory may hold                                                                                                        |
| [`max-param-properties`](#max-param-properties)   | How many properties an object parameter may have                                                                                                          |
| [`max-return-properties`](#max-return-properties) | How many properties the object a function returns may have                                                                                                |
| [`cognitive-complexity`](#cognitive-complexity)   | How complex each function may be to read                                                                                                                  |

## Install

```sh
npm install --save-dev eslint-plugin-file-contract
```

Node.js 20.19 or later is required.

Some options read types across files. They need the TypeScript compiler API, which they load only when used:
`propFunctions`, `propValues` and `returnFunctions`.

- TypeScript 5.x or 6.x: the `typescript` package is enough.
- TypeScript 7 (the native port): the `typescript` package has no compiler API.
  Also install [`@typescript/typescript6`](https://www.npmjs.com/package/@typescript/typescript6), which provides the TypeScript 6 API next to TypeScript 7.
  The plugin uses it when `typescript` has no compiler API.

  ```sh
  npm install --save-dev @typescript/typescript6
  ```

With ESLint, `@typescript-eslint/parser` has its own TypeScript 7 requirements. See [typescript-eslint](https://typescript-eslint.io/) for them.

## Usage

### oxlint

```jsonc
// .oxlintrc.json
{
  "jsPlugins": ["eslint-plugin-file-contract"],
  "overrides": [
    {
      "files": ["src/features/**"],
      "rules": {
        "file-contract/allowed-files": [
          "error",
          {
            "allowed": ["*/index.tsx", "*/service.ts"],
            "scope": "src/features",
          },
        ],
      },
    },
    {
      "files": ["src/features/*/service.ts"],
      "rules": {
        "file-contract/file-contract": [
          "error",
          {
            "role": "feature service.ts",
            "imports": [{ "from": "react" }, { "from": "@/libs/**" }],
            "exports": [
              { "kind": "function", "name": "use*" },
              { "kind": "type" },
            ],
            "declarations": ["function", "type"],
          },
        ],
      },
    },
  ],
}
```

### ESLint

Parse TypeScript with [`@typescript-eslint/parser`](https://typescript-eslint.io/packages/parser).

```js
// eslint.config.js
import tsParser from "@typescript-eslint/parser";
import fileContract from "eslint-plugin-file-contract";

export default [
  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: {
      parser: tsParser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: { "file-contract": fileContract },
  },
  {
    files: ["src/features/**"],
    rules: {
      "file-contract/allowed-files": [
        "error",
        { allowed: ["*/index.tsx", "*/service.ts"], scope: "src/features" },
      ],
    },
  },
  {
    files: ["src/features/*/service.ts"],
    rules: {
      "file-contract/file-contract": [
        "error",
        {
          role: "feature service.ts",
          imports: [{ from: "react" }, { from: "@/libs/**" }],
          exports: [{ kind: "function", name: "use*" }, { kind: "type" }],
          declarations: ["function", "type"],
        },
      ],
    },
  },
];
```

The option types are exported for configs written in TypeScript:
`FileContractOptions`, `AllowedFilesOptions`, `FilesPerDirectoryOptions`, `MaxParamPropertiesOptions` and `MaxReturnPropertiesOptions`.

### Temporary mode (without installing)

To try the rules on a project that does not have the plugin, or to run a one-off check, use the `file-contract` command.
It needs no install and no change to the project's lint config:

```sh
npx -p eslint -p @typescript-eslint/parser -p eslint-plugin-file-contract file-contract src
```

With pnpm, use `pnpx` (or `pnpm dlx`):

```sh
pnpx --package=eslint --package=@typescript-eslint/parser --package=eslint-plugin-file-contract file-contract src
```

`npx -p` and `pnpx --package` install the packages for this run only.
Add `-p typescript` (`--package=typescript` with pnpx) when the config uses `propFunctions`, `propValues` or `returnFunctions`.
In a TypeScript 7 project, add `-p @typescript/typescript6` (`--package=@typescript/typescript6`) instead.

The rules come from `file-contract.config.mjs` (or `.js` / `.json`) in the current directory, or from `--config <path>`.
Keep it outside the project, such as `--config ../file-contract.config.mjs`, to leave the project untouched.

```js
// file-contract.config.mjs
export default [
  { ignores: ["src/generated/**"] },
  {
    files: ["src/features/**"],
    allowedFiles: {
      allowed: ["*/index.tsx", "*/service.ts"],
      scope: "src/features",
    },
  },
  {
    files: ["src/features/*/service.ts"],
    fileContract: {
      role: "feature service.ts",
      imports: [{ from: "react" }, { from: "@/libs/**" }],
      exports: [
        {
          kind: "function",
          name: "use*",
          cognitiveComplexity: 15,
          complexity: 10,
          maxLinesPerFunction: {
            max: 80,
            skipBlankLines: true,
            skipComments: true,
          },
          maxParamProperties: 3,
          maxReturnProperties: 10,
        },
        { kind: "type" },
      ],
      declarations: ["function", "type"],
      maxLines: { max: 300, skipBlankLines: true, skipComments: true },
    },
  },
];
```

Each entry takes `files`, `ignores`, and the options of [`fileContract`](#file-contract), [`allowedFiles`](#allowed-files), [`filesPerDirectory`](#files-per-directory), [`maxParamProperties`](#max-param-properties), [`maxReturnProperties`](#max-return-properties) and [`cognitiveComplexity`](#cognitive-complexity).
An entry with only `ignores` ignores those files everywhere.
An entry with only `settings` sets them for every file, such as the message language of every rule (see [Messages in Japanese](#messages-in-japanese)).
It cannot be limited to some files, since oxlint takes settings only at the top level of its config.

The size of a role's files and exported functions goes in its contract, as above: see [size limits](#size-limits).
These limits work the same with ESLint and oxlint, and their messages name the role.

To limit every function in the files instead, nested callbacks and non-exported functions included, an entry also takes these keys, which run the linter's own rules with the options given (a number or an object):

| Key                   | Rule                                                                                    | Limits                                                                  |
| --------------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `complexity`          | [`complexity`](https://eslint.org/docs/latest/rules/complexity)                         | Cyclomatic complexity of each function, callbacks inside hooks included |
| `maxLines`            | [`max-lines`](https://eslint.org/docs/latest/rules/max-lines)                           | Lines in a file                                                         |
| `maxLinesPerFunction` | [`max-lines-per-function`](https://eslint.org/docs/latest/rules/max-lines-per-function) | Lines in a function                                                     |
| `maxParams`           | [`max-params`](https://eslint.org/docs/latest/rules/max-params)                         | Parameters of a function                                                |

```js
// file-contract.config.mjs
export default [
  {
    files: ["src/**/*.{ts,tsx}"],
    complexity: 10,
    maxLinesPerFunction: 80,
    maxParams: 3,
    maxParamProperties: { max: 7 },
    maxReturnProperties: { max: 10 },
  },
];
```

With the plugin installed, use oxlint's and ESLint's built-in `complexity`, `max-lines`, `max-lines-per-function` and `max-params` directly for this.
Globs are relative to the current directory.

The command runs ESLint with only this config: the project's own ESLint config and inline `eslint` comments are ignored.
It checks the patterns given (the current directory by default) and exits with 1 when anything is reported, and 2 on errors.
`--format json` prints ESLint's JSON output.

#### Running oxlint instead of ESLint

Pass `--engine oxlint` to run the same config with oxlint. It needs `oxlint` instead of `eslint` and `@typescript-eslint/parser`:

```sh
npx -p oxlint -p eslint-plugin-file-contract file-contract --engine oxlint src
```

```sh
pnpx --package=oxlint --package=eslint-plugin-file-contract file-contract --engine oxlint src
```

The command writes an oxlint config to a temporary directory and runs oxlint with it, loading the plugin through `jsPlugins`.
Only the configured rules run: oxlint's default rules are turned off, and the project's `.oxlintrc.json` and nested configs are not read.
The limits in a contract run in the plugin, as with ESLint. An entry's own `complexity`, `maxLines`, `maxLinesPerFunction` and `maxParams` run oxlint's built-in rules of the same names, which take the same options as ESLint's.

It differs from the ESLint engine in a few ways:

- An entry cannot have both rules and `ignores`, since oxlint's overrides have no `ignores`. Narrow its `files` instead. Entries with only `ignores` work as before.
- oxlint skips files listed in `.gitignore` and `.eslintignore`, and follows inline `eslint-disable` / `oxlint-disable` comments.
- `--format` takes oxlint's formats, such as `default`, `json` or `unix`.

oxlint is much faster. On a monorepo of about 2,600 TypeScript files, checking the size limits and both `max-*-properties` rules took about 7.8 s with ESLint and 0.6 s with oxlint. The reports were the same, except for 2 files that oxlint skipped through the project's ignore files.

## Rules

### `file-contract`

Declares per role what a file may contain, and reports everything else.
Use one config entry per role, matched to its files with `files` globs.

| Option                | Description                                                                                                                                                                                            |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `role`                | **Required.** The role's name, shown in every message. Make it say where the file is, such as `"feature service.ts"`.                                                                                  |
| `imports`             | Modules that may be imported or re-exported. See [imports](#imports).                                                                                                                                  |
| `exports`             | Declarations that may be exported. See [exports](#exports).                                                                                                                                            |
| `declarations`        | Non-exported top-level declarations: kinds `"function"`, `"constant"`, `"type"` and `"errorClass"`, or entries with conditions. See [declarations](#declarations) and [error classes](#error-classes). |
| `defaultExport`       | When `true`, allows `export default <identifier>`, such as Storybook's `export default meta`. Other default exports are reported.                                                                      |
| `sideEffects`         | Functions that may be called at the top level, such as `"WebBrowser.maybeCompleteAuthSession"`. A method chain on the call, such as `scenarioTest(s).given(…).step(…)`, counts as the call.            |
| `maxLines`            | The most lines a file may have. See [size limits](#size-limits).                                                                                                                                       |
| `maxLinesPerFunction` | The most lines each function in the file may have. See [size limits](#size-limits).                                                                                                                    |
| `cognitiveComplexity` | The highest cognitive complexity each function in the file may have. See [size limits](#size-limits).                                                                                                  |
| `locale`              | Message language: `"en"` (default) or `"ja"`.                                                                                                                                                          |
| `extends`             | The name of a shared contract in `settings["file-contract"].roles` to start from. See [shared roles](#shared-roles).                                                                                   |

An omitted option allows nothing.
`let`, `class`, `export *` and value re-exports from another module (`export { a } from "./a"`) are always reported.
The one exception is a class that extends an error, which `"errorClass"` allows.

#### declarations

A kind string, such as `"function"`, allows every non-exported top-level declaration of that kind.
An object allows only the declarations of its `kind` that meet all of its conditions.
A declaration is allowed when it matches any entry.

| Field        | Description                                                                                                      |
| ------------ | ---------------------------------------------------------------------------------------------------------------- |
| `kind`       | **Required.** `"function"`, `"constant"`, `"type"` or `"errorClass"`.                                            |
| `name`       | A glob for the declared name, as in [exports](#exports).                                                         |
| `annotation` | Type patterns for the variable's annotation, as in [exports](#exports). Variables without one do not match.      |
| `renderedIn` | Names of JSX elements, such as `["Suspense"]`. The declaration must be rendered, and only rendered, inside them. |

With `renderedIn`, every use of the name in the file must be a JSX element, such as `<BookDetailContent />`, among the children of one of the listed elements.
Other elements may come in between, such as `<Suspense><div><BookDetailContent /></div></Suspense>`.
A declaration that is never rendered, that is rendered outside those elements, or that is used as a value, such as `{ BookDetailContent }`, does not match.
A component passed in an attribute, such as `<Suspense fallback={<Loading />}>`, is not a child.
Elements match by the name written in JSX, so `<React.Suspense>` needs `"React.Suspense"`, and an aliased import needs its local name.

This lets a view file keep the component that suspends next to the `Suspense` that wraps it, while it still declares no other components or functions:

```json
{
  "declarations": [
    "type",
    {
      "annotation": ["FC<Props>"],
      "kind": "function",
      "renderedIn": ["Suspense"]
    }
  ],
  "exports": [{ "annotation": ["FC<Props>"], "kind": "function" }],
  "role": "feature view"
}
```

```tsx
export const BookDetail: FC<Props> = (props) => (
  <Suspense fallback={<p>Loading</p>}>
    <BookDetailContent {...props} />
  </Suspense>
);

// Allowed: rendered only as a child of Suspense.
const BookDetailContent: FC<Props> = ({ bookId }) => {
  const { title } = useService({ bookId });
  return <h1>{title}</h1>;
};

// Reported: rendered outside Suspense.
const BookRow: FC<Props> = () => <li />;
```

```text
feature view cannot declare function BookRow. Allowed declarations: type, function (annotated FC<Props>, rendered only as a child of Suspense).
```

The object form also works in the `declarations` of a [shared role](#shared-roles).

#### Error classes

`"errorClass"` is a class declaration whose `extends` names `Error` or another class ending in `Error`, such as `class CliError extends Error {}` or `class TimeoutError extends CliError {}`.
Allow it in `declarations`, or in `exports` with a `name`, to keep error types as classes for `instanceof`, while every other class is still reported.

```json
{
  "declarations": ["function", "errorClass"],
  "exports": [
    { "kind": "function" },
    { "kind": "errorClass", "name": "*Error" }
  ],
  "role": "cli helper"
}
```

The superclass must be a plain identifier: `class A extends errors.CliError {}` is reported.

#### imports

Each entry allows the modules that match it.

| Field      | Description                                                                                                        |
| ---------- | ------------------------------------------------------------------------------------------------------------------ |
| `from`     | A glob for the module specifier, such as `"react"`, `"./schema"` or `"@/libs/**"`. Required unless `group` is set. |
| `group`    | The name of a group in `settings["file-contract"].importGroups`. See [import groups](#import-groups).              |
| `not`      | Globs to subtract from `from`.                                                                                     |
| `typeOnly` | When `true`, only `import type` is allowed.                                                                        |
| `names`    | Globs for the names that may be imported as values. Type imports are not restricted.                               |

A side-effect import (`import "./polyfill"`) and an import mixing types and values count as value imports.

#### Import groups

Name groups of modules once in `settings["file-contract"].importGroups`, and allow them in any role with `{ group }`.
Messages list a group by its name and its modules, so a report says what kind of module may be imported.

```json
{
  "settings": {
    "file-contract": {
      "importGroups": {
        "shared.ui": [
          { "from": "@/shared/features/*" },
          { "from": "@/shared/components/*" }
        ],
        "ui": [{ "from": "@acme/ui" }]
      }
    }
  }
}
```

```json
"imports": [
  { "group": "shared.ui" },
  { "group": "ui", "names": ["use*"] },
  { "from": "react" }
]
```

```text
feature service.ts cannot import "swr". Allowed imports: shared.ui (@/shared/features/*, @/shared/components/*), ui (@acme/ui) (values use* only), react.
```

A group entry takes `names`, `not` and `typeOnly` like a `from` entry.
`names` and `typeOnly` replace those of each module in the group, and `not` is added to theirs.
A group lists `from` entries only; it cannot contain another group.
A group that is not defined stops the lint with an error.
In the [temporary mode](#temporary-mode-without-installing), put the groups in a `settings` entry.

#### exports

Each entry allows the exported declarations that match it.
When an export matches several entries, an aspect that any of them leaves open is not checked.

| Field                 | Description                                                                                                                          |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `kind`                | `"function"`, `"constant"`, `"type"` or `"errorClass"`. Required unless `group` is set.                                              |
| `group`               | The name of a group in `settings["file-contract"].exportGroups`. See [export groups](#export-groups).                                |
| `name`                | A glob for the exported name. Any name when omitted.                                                                                 |
| `definition`          | A type pattern for the right-hand side of a type alias, such as `"z.infer<typeof *>"`. Interfaces and re-exported types never match. |
| `annotation`          | Type patterns for the variable's annotation, such as `["FC", "FC<Props>"]`. Variables without one are reported.                      |
| `satisfies`           | Type patterns for the initializer's `satisfies` type. Initializers without `satisfies` are reported.                                 |
| `asConst`             | With `true`, the initializer must be `as const`, optionally followed by `satisfies`, such as `{ a: 1 } as const satisfies T`.        |
| `call`                | Patterns for the function the initializer calls, such as `["defineSpec"]`.                                                           |
| `returns`             | Type patterns for a function's return annotation. Functions without one are reported.                                                |
| `paramTypes`          | Type patterns for each parameter's annotation. Parameters without one are reported.                                                  |
| `params`              | Where parameter types must come from. See [params](#params).                                                                         |
| `optionsParam`        | With `params`, allows the last parameter (from the 2nd on) to be an options object instead. See [params](#params).                   |
| `returnFunctions`     | Name globs for function-valued properties of an object literal the function returns, such as `["handle*"]`. Needs `typescript`.      |
| `propFunctions`       | Name globs for function-typed props of a component, or function-typed properties of a type, such as `["on*"]`. Needs `typescript`.   |
| `propValues`          | Restricts the types of a component's props, or a type's properties, to primitives. Needs `typescript`.                               |
| `cognitiveComplexity` | The highest cognitive complexity of the function. See [size limits](#size-limits).                                                   |
| `complexity`          | The highest cyclomatic complexity of the function. See [size limits](#size-limits).                                                  |
| `maxLinesPerFunction` | The most lines the function may have. See [size limits](#size-limits).                                                               |
| `maxParamProperties`  | The most properties one object parameter of the function may have. See [size limits](#size-limits).                                  |
| `maxReturnProperties` | The most properties an object the function returns may have. See [size limits](#size-limits).                                        |

#### Export groups

Name the shapes of exports once in `settings["file-contract"].exportGroups`, and allow them in any role with `{ group }`.
Messages list a group by its name and its entries, so a report says which shape of export the role takes.

```json
{
  "settings": {
    "file-contract": {
      "exportGroups": {
        "service": [
          {
            "kind": "function",
            "name": "useService",
            "returnFunctions": ["handle*"]
          },
          { "kind": "type", "name": "Params" }
        ],
        "mocks": [
          {
            "kind": "constant",
            "name": "*Mocks",
            "asConst": true,
            "satisfies": ["Record<string, Handler[]>"]
          }
        ]
      }
    }
  }
}
```

```json
"exports": [{ "group": "service" }, { "group": "mocks", "name": "*PropsMocks" }]
```

```text
feature service.ts cannot export function fetchItems. Allowed exports: service (function useService, type Params), mocks (constant *PropsMocks).
```

Every other field of a group entry replaces that field of each entry in the group, such as `name` above.
A group lists entries with a `kind`; it cannot contain another group.
The keys of those entries are checked, but not their values.
A group that is not defined stops the lint with an error.
In the [temporary mode](#temporary-mode-without-installing), put the groups in a `settings` entry, as for [import groups](#import-groups).

#### Shared roles

Write a contract once in `settings["file-contract"].roles`, and start a rule from it with `extends`.
The rule's `imports`, `exports`, `declarations` and `sideEffects` come after the shared role's.
Its other options, such as `maxLines`, replace the shared role's.

```json
{
  "settings": {
    "file-contract": {
      "roles": {
        "service": {
          "declarations": ["type"],
          "exports": [{ "group": "service" }],
          "imports": [{ "from": "react" }, { "from": "./graphqls/*" }]
        }
      }
    }
  }
}
```

```json
{
  "extends": "service",
  "imports": [{ "from": "@/libs/form" }],
  "role": "feature service.ts"
}
```

```text
feature service.ts (extends service) cannot import "@/libs/fetcher". Allowed imports: react [service], ./graphqls/* [service], @/libs/form.
```

Messages name the shared role after the rule's `role`, and mark each allowed import and export that comes from it with `[service]`.
A report still lists everything the file may import and export, and says which part to change in the shared role and which in the rule.
A shared role cannot extend another role, and has no `role` or `locale` of its own.
A role that is not defined stops the lint with an error.
In the [temporary mode](#temporary-mode-without-installing), put the roles in a `settings` entry, as for [import groups](#import-groups).

#### Patterns

There are two kinds of patterns:

- **Globs** match module specifiers, file paths and names.
  `*` does not cross `/`, and `**` does.
  A `*` at the start of a path segment does not match names starting with `.`, so `../**/components/*` with `not: ["**/*/components/*"]` matches only a parent's components.
  `*(pattern)` repeats a pattern zero or more times and `+(pattern)` one or more times, and `|` separates alternatives inside, such as `*(features/*/|widgets/*/)`.
  Unlike `**`, a repeated pattern keeps the structure of each level; see [nested directories](#nested-directories).
  `[a-z]` matches one character of a class and `[!a-z]` or `[^a-z]` one character outside it, such as `on[A-Z]*` for `onPress` but not `once`. A class never matches `/`, and a negated class at the start of a path segment does not match `.`.
  `\` makes the next character literal, such as `app/\[id\].tsx` for a file named `[id].tsx`.
- **Type patterns** match the text of a type with whitespace removed, against the whole string.
  These are `definition`, `annotation`, `satisfies`, `call`, `returns`, `paramTypes`, `propValues.types` and the values of `propValues.named`.
  Here `*` matches an identifier, including `.`, such as `FragmentOf<typeof *>`.

Types are not inferred: a declaration without an annotation never matches a type pattern.

#### params

`params` lists the modules, and optionally the type names, that parameter types must be derived from:

```js
{
  kind: "function",
  name: "transform*",
  params: [
    { from: "@/libs/graphql", names: ["ResultOf", "VariablesOf"] },
    { from: "./schema", names: ["*Values"] },
  ],
}
```

Same-file type aliases and type parameter constraints are followed.
Arrays, `readonly`, indexed access, unions with `null` / `undefined`, and built-in type functions such as `Pick` are checked by their contents.
Primitives, handwritten types and parameters without annotations are reported.

`optionsParam: { maxProperties: 2 }` also accepts a final options parameter.
It must be an object type with only properties: a type literal or a same-file alias.
Each property must be `string`, `number`, `boolean`, a literal, `null` or `undefined`, or a union of these.

#### propFunctions and propValues

A component's props type is taken from the first type argument of the variable's annotation (such as `FC<Props>`), or from the annotation of the function's first parameter.
On a `kind: "type"` entry, the properties of the type alias or interface are checked instead.

Type literals, intersections, type aliases and `interface` inheritance are followed.
Imported types are resolved with the nearest `tsconfig.json`.
`Partial` / `Readonly` / `Required` are checked by their contents, and `Pick` / `Omit` narrow the keys.
`PropsWithChildren<T>` (or `React.PropsWithChildren<T>`) is checked as `T` with a `children` prop of type `ReactNode`, so list `children` in `slots` to allow it.
Types from `node_modules`, such as `ComponentProps<typeof Button>`, are not followed, and their props are not checked.
With `propValues: { unresolved: "report" }`, such a part of the props type is reported instead.

`propValues` allows `string`, `number`, `boolean`, literals, template literals, `null`, `undefined` and unions of these.
Functions are allowed when their parameters meet the same condition.

| Field        | Description                                                                                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `arrays`     | When `true`, arrays of allowed types are allowed too.                                                                                                                    |
| `slots`      | Name globs, such as `["children", "*Element"]`, for props that may also be `ReactNode`, `ReactElement` or `JSX.Element`.                                                 |
| `types`      | Type patterns, such as `["FragmentOf<typeof *>"]`, that count as primitives.                                                                                             |
| `named`      | Name globs mapped to type patterns, such as `{ "masked*": ["FragmentOf<typeof *>"] }`. Props whose names match a key may also take those types, the same way as `types`. |
| `typesFrom`  | Imports, such as `[{ from: "../../models/*/types", names: ["*Row"] }]`, whose types count as primitives. See below.                                                      |
| `unresolved` | `"report"` reports a part of the props type that cannot be followed, such as `ComponentProps<"button">`, instead of skipping its props. Defaults to `"ignore"`.          |

`named` limits a type to props with certain names.
With the following, `maskedBook: FragmentOf<typeof BookFragment>` and `refetchQueries: InternalRefetchQueriesInclude` are allowed, while `book: FragmentOf<typeof BookFragment>` is reported.
When several keys match a prop, it may take the types of all of them.

```js
propValues: {
  arrays: true,
  named: {
    "masked*": ["FragmentOf<typeof *>"],
    refetchQueries: ["InternalRefetchQueriesInclude"],
  },
}
```

`typesFrom` allows the types that the file imports from certain modules, in the same `{ from, names }` form as [params](#params).
`names` is compared with the name in the module, not with a name given by `as`, and leaving it out allows every type from the module.
With the following, `books: BookRow[]` is allowed when `BookRow` is imported from `../../models/book/types`, while a handwritten `type BookRow = { … }` is reported.

```js
propValues: {
  arrays: true,
  typesFrom: [{ from: "../../models/*/types", names: ["*Row"] }],
}
```

As with `params`, indexed access, intersections and built-in type functions such as `Pick` are checked by their contents, so `BookRow["title"]` and `Pick<BookRow, "id">` are allowed too.
Only imports written in the checked file count, so `from` is always relative to that file.
Props declared in another file, such as an imported `Props`, do not match `typesFrom`.
`typesFrom`, `types` and `named` can be used together, and a type matching any of them is allowed.

#### returnFunctions

Function-valued properties are function expressions, methods, `useCallback` calls, calls to hooks that return functions, and identifiers bound to any of these.
The setters of `useState` and `useReducer` count too.
Whether a hook returns a function is decided by reading its definition, resolved with `tsconfig.json`.
Hooks in `node_modules` are treated as not returning functions.
Functions in object literals nested in the returned object, such as `calendar: { onPress: () => {} }`, are checked too, so grouping them into an object does not get around the names.

#### Size limits

A contract can limit the size of a role's files and exported functions, next to the rest of the contract:

```js
{
  role: "feature service.ts",
  exports: [
    {
      kind: "function",
      name: "use*",
      complexity: 10,
      maxLinesPerFunction: 80,
      maxParamProperties: 3,
      maxReturnProperties: 8,
    },
    { kind: "type" },
  ],
  maxLines: 300,
}
```

```text
src/features/menu/service.ts
  9:10  error  In feature service.ts, function useService returns an object with 9 properties, but at most 8 are allowed. Split the function or the object.  file-contract/file-contract
```

| Option                | Where              | Limits                                                                                                                                       |
| --------------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `maxLines`            | The contract       | Lines in the file. A number, or `{ max, skipBlankLines, skipComments }` as in [`max-lines`](https://eslint.org/docs/latest/rules/max-lines). |
| `maxLinesPerFunction` | An `exports` entry | Lines in the function, from its first to its last line. A number, or `{ max, skipBlankLines, skipComments }`.                                |
| `maxLinesPerFunction` | The contract       | Lines in every function of the file, nested and non-exported ones included. Takes the same values.                                           |
| `complexity`          | An `exports` entry | Cyclomatic complexity of the function. A number, or `{ max, variant }` with `variant` `"classic"` (default) or `"modified"`.                 |
| `cognitiveComplexity` | An `exports` entry | Cognitive complexity of the function. A number, or `{ max, variant }` with `variant` `"sonar"` (default) or `"biome"`.                       |
| `cognitiveComplexity` | The contract       | Cognitive complexity of every function of the file, nested and non-exported ones included.                                                   |
| `maxParamProperties`  | An `exports` entry | Properties of each object parameter, counted as [`max-param-properties`](#max-param-properties) counts them.                                 |
| `maxReturnProperties` | An `exports` entry | Properties of each returned object, counted as [`max-return-properties`](#max-return-properties) counts them.                                |

Complexity is counted as oxlint's `complexity` rule counts it: it starts at 1 and adds 1 for each `if`, conditional expression, `catch`, loop, `&&`, `||`, `??`, logical assignment, default value and `?.`.
A `switch` adds 1 for each `case` other than `default` in the classic variant, and 1 in all in the modified one.

Cognitive complexity follows [SonarSource's specification](https://www.sonarsource.com/docs/CognitiveComplexity.pdf), which weighs nesting rather than counting paths:

- `if`, conditional expressions, `switch`, loops and `catch` add 1 plus the nesting level, and nest what they contain.
- `else if` and `else` add 1, without the nesting level, and nest what they contain.
- `break` and `continue` with a label add 1.
- Each run of the same logical operator adds 1: `a && b && c` is 1, `a && b || c` is 2. Parentheses do not split a run.

Unlike the specification, a nested function such as a `useCallback` callback adds nothing to the function around it: it is counted on its own, from nesting level 0, as with the other limits. Recursion is not counted.

The `"biome"` variant counts as Biome's [`noExcessiveCognitiveComplexity`](https://biomejs.dev/linter/rules/no-excessive-cognitive-complexity/) does, for projects moving from Biome without changing their scores.
It also adds 1 for `finally` and `with`, lets parentheses split a run of logical operators, starts a nested function one level deeper than where it is, and, like Biome, takes one level too many off the nesting when leaving an `else`, so what follows an `if` / `else` counts shallower.
With `skipComments`, a line counts as a comment only when it has nothing but comments; with `skipBlankLines`, empty lines are not counted. The empty line after the final line break is never counted.

The limits in an `exports` entry apply only to the exported function itself: functions nested in it, such as `useCallback` callbacks, and functions that are not exported are not checked.
`maxLinesPerFunction` and `cognitiveComplexity` in the contract cover every function in the file instead, like [`max-lines-per-function`](https://eslint.org/docs/latest/rules/max-lines-per-function); an exported function whose entry sets its own limit is checked by that entry only.
When an export matches several entries, the loosest limit applies, and an entry without the key leaves it unchecked.
To limit every function in files without a contract, use [`max-param-properties`](#max-param-properties), [`max-return-properties`](#max-return-properties), [`cognitive-complexity`](#cognitive-complexity) and the linter's own `complexity` and `max-lines-per-function`.

### `allowed-files`

Declares the files that may exist under a directory, and reports any other file, empty files included.
`file-contract` decides what a file may contain; `allowed-files` decides whether the file may exist at all.

| Option    | Description                                                                                        |
| --------- | -------------------------------------------------------------------------------------------------- |
| `scope`   | **Required.** The directory. The part of each path after `/<scope>/` is matched against `allowed`. |
| `allowed` | **Required.** Globs relative to `scope`.                                                           |
| `locale`  | Message language: `"en"` (default) or `"ja"`.                                                      |

Linters only visit JavaScript and TypeScript files, so other files such as images are not checked.
Apply the rule to the same directory as `scope`, such as `files: ["src/features/**"]`.

#### Nested directories

When a directory may nest copies of itself to any depth, repeat the nesting with `*(pattern)` instead of listing each depth:

```js
{
  files: ["src/features/**"],
  rules: {
    "file-contract/allowed-files": [
      "error",
      {
        scope: "src/features",
        allowed: ["*/*(features/*/)index.tsx", "*/*(features/*/)service.ts"],
      },
    ],
  },
}
```

This allows `home/index.tsx`, `home/features/list/index.tsx`, `home/features/list/features/item/index.tsx` and so on, but not `home/parts/index.tsx`.
`**/index.tsx` would allow that one too.

Since `allowed-files` then decides where files may sit, the `files` of the entries that give each role its contract can use `**` for the depth, such as `src/features/*/**/features/*/index.tsx` for every nested `index.tsx`.

### `files-per-directory`

Limits how many files of each kind one directory may hold.
Use it when file names alone, such as `Button.tsx`, cannot carry a role the way `index.tsx` does: with at most one `.tsx` per directory, the directory itself names the component.

```js
{
  files: ["src/components/**"],
  rules: {
    "file-contract/files-per-directory": [
      "error",
      {
        groups: [
          { files: ["*.test.tsx"] },
          { files: ["*.stories.tsx"], max: 1 },
          { files: ["*.tsx"], max: 1 },
        ],
      },
    ],
  },
}
```

With this config, `src/components/button/` may hold `Button.tsx`, `Button.stories.tsx`, any number of `*.test.tsx`, and any `.ts` files, but a second `.tsx` or a second `.stories.tsx` is reported:

```text
src/components/button/Icon.tsx
  1:1  error  A directory may hold at most 1 file matching *.tsx, but this one holds 2: Button.tsx, Icon.tsx.  file-contract/files-per-directory
```

| Option   | Description                                                                                               |
| -------- | --------------------------------------------------------------------------------------------------------- |
| `groups` | **Required.** Kinds of files, each with `files` (name globs) and `max` (the most one directory may hold). |
| `locale` | Message language: `"en"` (default) or `"ja"`.                                                             |

Each file name counts toward the **first** group whose `files` it matches, so list narrower groups such as `*.stories.tsx` before wider ones such as `*.tsx`.
A group without `max` has no limit, which lets you exempt files such as tests from a later group.
Files matching no group are not counted.
Only files directly in the directory are counted, not those in subdirectories.
Every file over the limit is reported, including the first one, since the rule cannot tell which file is the extra one.

### `max-param-properties`

Limits how many properties an object parameter may have, such as the props of a component or the options of a hook.
It checks every function, including callbacks inside hooks such as `useCallback`.

```js
"file-contract/max-param-properties": ["error", { max: 5 }]
```

```text
src/features/menu/index.tsx
  3:22  error  The 1st parameter of function Menu has 6 properties, but at most 5 are allowed. Split the function or the object.  file-contract/max-param-properties
```

| Option   | Description                                                      |
| -------- | ---------------------------------------------------------------- |
| `max`    | The most properties one object parameter may have. Default: `7`. |
| `locale` | Message language: `"en"` (default) or `"ja"`.                    |

A parameter counts as the larger of:

- its destructured keys, without the rest element, such as 2 for `({ a, b, ...rest })`;
- the properties of its type, when it is written inline or declared in the same file. An intersection adds up its parts, a union counts as its largest member, and `Partial`, `Readonly` and `Required` are seen through.

The type of the first parameter is also read from the variable, as in `const Menu: FC<Props> = (props) => ...`.
Types imported from other files are not resolved and count as 0.

### `max-return-properties`

Limits how many properties the object a function returns may have, such as what a custom hook returns.
It checks every function on its own, including callbacks inside hooks.

```js
"file-contract/max-return-properties": ["error", { max: 10 }]
```

```text
src/features/menu/service.ts
  9:10  error  Function useService returns an object with 11 properties, but at most 10 are allowed. Split the function or the object.  file-contract/max-return-properties
```

| Option   | Description                                                               |
| -------- | ------------------------------------------------------------------------- |
| `max`    | The most properties an object a function returns may have. Default: `10`. |
| `locale` | Message language: `"en"` (default) or `"ja"`.                             |

It counts:

- the properties of each object literal in a `return` or an arrow function's body, where a spread such as `...rest` counts as 1. `as`, `satisfies` and `!` are seen through;
- the properties of the return type, when it is written inline or declared in the same file. `Promise<T>` counts as `T`.

An object written inline as a property's value, such as `calendar: { onPress, markedDates }` or `calendar: { onPress: () => void; markedDates: Dates }` in the return type, counts as its own properties (an empty one as 1), so grouping values into nested objects does not lower the count.
A property whose value is a variable or whose type is a named type, such as `user: User`, counts as 1.

An object built in a variable and then returned is not counted unless the return type says so.

### `cognitive-complexity`

Limits the cognitive complexity of every function, nested ones included, each counted on its own.
It counts as the `cognitiveComplexity` option of `file-contract` does; see [size limits](#size-limits).
Use it for files that have no contract, or for a whole project at once.

```js
"file-contract/cognitive-complexity": ["error", { max: 10 }]
```

```text
src/libs/compare.ts
  12:7  error  Function compareNumbers has a cognitive complexity of 16, but at most 10 is allowed. Split the function.  file-contract/cognitive-complexity
```

| Option    | Description                                                                                               |
| --------- | --------------------------------------------------------------------------------------------------------- |
| `max`     | The highest cognitive complexity a function may have. Default: `15`.                                      |
| `variant` | `"sonar"` (default) follows SonarSource's specification; `"biome"` gives the same scores as Biome's rule. |
| `locale`  | Message language: `"en"` (default) or `"ja"`.                                                             |

## Example: a feature folder

One way to split a feature into files whose roles stay apart.
The view, the state, and the pure transforms each live in their own file:

```js
const feature = "src/features/*";

export default [
  {
    files: [`${feature}/index.tsx`],
    rules: {
      "file-contract/file-contract": [
        "error",
        {
          role: "feature index.tsx",
          imports: [{ from: "react" }, { from: "@/ui" }, { from: "./service" }],
          exports: [
            {
              kind: "function",
              annotation: ["FC<Props>"],
              propFunctions: ["on*"],
            },
            { kind: "type", name: "Props" },
          ],
          declarations: ["type"],
        },
      ],
    },
  },
  {
    files: [`${feature}/service.ts`],
    rules: {
      "file-contract/file-contract": [
        "error",
        {
          role: "feature service.ts",
          imports: [
            { from: "react" },
            { from: "swr" },
            { from: "./transform" },
          ],
          exports: [
            {
              kind: "function",
              name: "useService",
              returnFunctions: ["handle*"],
            },
          ],
          declarations: ["type"],
        },
      ],
    },
  },
  {
    files: [`${feature}/transform.ts`],
    rules: {
      "file-contract/file-contract": [
        "error",
        {
          role: "feature transform.ts",
          imports: [{ from: "**", typeOnly: true }],
          exports: [{ kind: "function", name: "transform*" }, { kind: "type" }],
          declarations: ["constant", "function", "type"],
        },
      ],
    },
  },
];
```

## Messages in Japanese

Set `locale: "ja"` on a rule to get its messages in Japanese.
To set it once for every rule of the plugin, use `settings`; a rule's own `locale` option still wins.

```json
{
  "settings": { "file-contract": { "locale": "ja" } }
}
```

In the [temporary mode](#temporary-mode-without-installing), put it in an entry of its own:

```js
// file-contract.config.mjs
export default [
  { settings: { "file-contract": { locale: "ja" } } },
  {
    files: ["src/features/*/service.ts"],
    fileContract: { role: "feature service.ts" },
  },
];
```

```text
feature service.ts では "swr" を import できません。import できるのは react, @/libs/** です。
```

## License

[MIT](./LICENSE)
