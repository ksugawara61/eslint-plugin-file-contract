# Changelog

## Unreleased

## 0.0.18

- `file-contract`: `declarations` takes objects with conditions, as well as kind strings, such as `{ kind: "function", annotation: ["FC<Props>"], renderedIn: ["Suspense"] }`. `name` and `annotation` work as in `exports`. `renderedIn` allows a declaration only when every use of it in the file is a JSX element among the children of the listed elements, so a view can keep the component that suspends next to its `Suspense`, while other components and functions are still reported. A component passed to `fallback` is not a child. Messages list the conditions of each entry.
- Globs take character classes. `[a-z]` matches one character of a class and `[!a-z]` (or `[^a-z]`) one character outside it, such as `on[A-Z]*` for `onPress` but not `once`, or `[a-z]*` for names that start in lowercase. A class never matches `/`, and a negated class at the start of a path segment does not match `.`. Because `[` now starts a class, write a literal bracket with `\`, such as `app/\[id\].tsx`; a `[` without a closing `]` is still literal.

## 0.0.17

- `file-contract`: `propValues` takes `typesFrom`, which allows types imported from certain modules, in the same `{ from, names }` form as `params`, such as `[{ from: "../../models/*/types", names: ["*Row"] }]`. Unlike `types`, a handwritten type with the same name is still reported. Types derived from them, such as `Pick<BookRow, "id">` and `BookRow["title"]`, are allowed too.

## 0.0.16

- `file-contract`: `declarations` and an `exports` entry's `kind` take `"errorClass"`, a class that extends `Error` or another class whose name ends in `Error`, such as `class CliError extends Error {}`. Error types can stay classes for `instanceof`, while every other class is still reported.
- `file-contract`: `propFunctions` and `propValues` check the props inside `PropsWithChildren<T>` (and `React.PropsWithChildren<T>`), with a `children` prop of type `ReactNode`. Before, a props type wrapped in it had no props checked.
- `file-contract`: `propValues` takes `unresolved: "report"`, which reports a part of the props type that cannot be followed, such as a type from `node_modules`, instead of skipping its props.

## 0.0.15

- `file-contract`: `propValues` takes `named`, which maps name globs to type patterns, such as `{ "masked*": ["FragmentOf<typeof *>"] }`. Props whose names match a key may also take those types, so a type such as `FragmentOf` can be limited to props named `masked*`.

## 0.0.14

- `file-contract`: Write a contract once in `settings["file-contract"].roles` and start a rule from it with `extends: "service"`. The rule's `imports`, `exports`, `declarations` and `sideEffects` come after the shared role's, and its other options replace the shared role's. Messages name the shared role, such as `feature service.ts (extends service)`, and mark the allowed imports and exports that come from it, such as `react [service]`. A shared role cannot extend another role.

## 0.0.13

- `file-contract`: Name shapes of exports in `settings["file-contract"].exportGroups` and allow them with `{ group: "service" }` in `exports`. Messages list a group by its name and its entries. Every other field of a group entry, such as `name`, replaces that field of each entry in the group.
- `file-contract`: Name groups of modules in `settings["file-contract"].importGroups` and allow them with `{ group: "shared.ui" }` in `imports`. Messages list a group by its name and its modules. A group entry takes `names`, `not` and `typeOnly`, which apply to each module in the group.

## 0.0.12

- Temporary mode: An entry with only `settings` sets them for every file, such as `{ settings: { "file-contract": { locale: "ja" } } }` for the message language of every rule. Both engines pass them to the rules.

## 0.0.11

- `file-contract`: An `exports` entry takes `asConst: true`, which requires the initializer to be asserted `as const`, optionally followed by `satisfies`, such as `{ … } as const satisfies Record<string, Route>`. Combine it with `satisfies` to require both.

## 0.0.10

- `file-contract`: a top-level method chain that starts with a call in `sideEffects`, such as `scenarioTest(scenario).given(…).step(…)`, is allowed as that call.

## 0.0.9

- `max-return-properties` and the `maxReturnProperties` of `file-contract`: An object literal nested in a returned object, or an object type written inline in the return type, now counts as its own properties instead of 1, so grouping values into nested objects such as `calendar: { onPress, markedDates }` no longer gets under the limit. This can report functions that passed before.
- `file-contract`: `returnFunctions` also checks functions in object literals nested in the returned object.

## 0.0.8

- New rule `cognitive-complexity`: limits the cognitive complexity of every function, counted as the `cognitiveComplexity` option of `file-contract` counts it, for files without a contract. Options: `max` (default 15), `variant` (`"sonar"` or `"biome"`) and `locale`. Temporary mode takes it as `cognitiveComplexity`.

## 0.0.7

- `file-contract`: A contract and an `exports` entry take `cognitiveComplexity`, which limits the cognitive complexity of every function in the file, or of the exported functions the entry matches. It follows SonarSource's specification, except that nested functions are counted on their own. `{ max, variant: "biome" }` counts as Biome's `noExcessiveCognitiveComplexity` does.

## 0.0.6

- `file-contract`: A contract takes `maxLines`, and an `exports` entry takes `maxLinesPerFunction` and `complexity`, to limit the lines of the file and the lines and cyclomatic complexity of the exported functions it matches. A contract's own `maxLinesPerFunction` limits every function in the file, nested ones included. Complexity is counted as oxlint's `complexity` rule counts it, and both engines give the same results.
- Temporary mode: The README puts size limits in the contract, with the entry-level `complexity`, `maxLines`, `maxLinesPerFunction` and `maxParams` kept for limiting every function.
- `file-contract`: An `exports` entry takes `maxParamProperties` and `maxReturnProperties`, which limit the properties of the object parameters and returned objects of the exported functions it matches, as `max-param-properties` and `max-return-properties` do for every function.

## 0.0.5

- Globs: `*(pattern)` repeats a pattern zero or more times and `+(pattern)` one or more times, with `|` for alternatives, such as `*/*(features/*/)index.tsx` for directories nested to any depth. A `*` or `+` right before `(` now starts such a group instead of matching literally.
- Locale: `settings["file-contract"].locale` sets the message language for every rule at once. A rule's own `locale` option still wins.

## 0.0.4

- Temporary mode: `--engine oxlint` runs the config with oxlint instead of ESLint, such as `npx -p oxlint -p eslint-plugin-file-contract file-contract --engine oxlint src`.

- `max-param-properties`: limits how many properties an object parameter may have, such as the props of a component. The temporary mode takes it as `maxParamProperties`.
- `max-return-properties`: limits how many properties the object a function returns may have, such as what a custom hook returns. The temporary mode takes it as `maxReturnProperties`.
- Temporary mode: entries also take `complexity`, `maxLines`, `maxLinesPerFunction` and `maxParams`, which run ESLint's rules of the same names.

## 0.0.3

- `files-per-directory`: limits how many files of each kind, such as `*.tsx` and `*.stories.tsx`, one directory may hold. The temporary mode takes it as `filesPerDirectory`.
- TypeScript 7: `propFunctions`, `propValues` and `returnFunctions` work in projects on TypeScript 7 when `@typescript/typescript6` is installed. The `typescript` peer dependency no longer has an upper bound.

## 0.0.2

- Temporary mode: the `file-contract` command checks a project with `file-contract` and `allowed-files` without installing or configuring the plugin there, such as `npx -p eslint -p @typescript-eslint/parser -p eslint-plugin-file-contract file-contract src`.

## 0.0.1

First release.
The rules were extracted from the [curio](https://github.com/ksugawara61/curio) monorepo, where they ran as `curio/file-contract` and `curio/allowed-files`.

- `file-contract`: declares per file role what a file may import, export and declare.
- `allowed-files`: declares which files may exist under a directory.
- Works with oxlint (`jsPlugins`) and ESLint 9 and 10 (flat config).
- Messages in English by default, and in Japanese with `locale: "ja"`.
