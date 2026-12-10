# Contributing

## Setup

```sh
pnpm install
```

## Checks

```sh
pnpm lint        # oxlint
pnpm fmt         # oxfmt (pnpm fmt:check to check only)
pnpm typecheck
pnpm test        # every rule test runs under both oxlint's and ESLint's RuleTester
pnpm test:e2e    # builds dist/ and runs it through the oxlint and ESLint CLIs
```

Rule tests live next to the rules in `src/rules/*.test.ts` and use `runRuleTests`.
It runs each case with both testers, so a rule cannot drift between oxlint and ESLint.
Assert `line` only for locations: the two testers count `column` differently.

User-facing messages live in `src/messages.ts`.
Add every new message in English and Japanese.

## Releasing

1. Update `version` in `package.json` and add an entry to `CHANGELOG.md`.
2. Merge to `main`, then publish a GitHub release tagged `v<version>`, such as `v0.1.0`.
3. The `Release` workflow checks that the tag matches `package.json`, runs the checks and publishes to npm with provenance.

The workflow publishes through npm [trusted publishing](https://docs.npmjs.com/trusted-publishers):
on npmjs.com, add this repository's `release.yml` workflow, with the `npm` environment, as a trusted publisher of the package.
If npm does not let you add a trusted publisher before the package exists, publish the first version once from your machine with `npm publish --access public`.
