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

End-to-end tests lint the project in `test/e2e/fixture` with the built plugin.
Each scenario is a directory `test/e2e/scenarios/<scenario>/`:

- `given.mjs` exports `given()`, the precondition: the fixture and the config it is linted with.
- `steps/` holds the scenario's steps, one function per file: running a CLI, then checking what it reported and its exit code.
- `e2e.test.mjs` calls `given()` and then the steps in order, one `test` per engine or option.

Steps stay with their scenario even when two scenarios have a similar one.
What several scenarios share and is not a step (spawning a CLI, reading its JSON output, the fixture's default violations) lives in `test/e2e/support/`.

User-facing messages live in `src/messages.ts`.
Add every new message in English and Japanese.

## Releasing

Add every user-facing change to the `## Unreleased` section of `CHANGELOG.md` in the PR that makes it.

1. On GitHub, run the `Release` workflow from `main` (Actions → Release → Run workflow) and choose `patch`, `minor` or `major`.
2. The workflow bumps `version` in `package.json`, moves the `## Unreleased` entries under the new version in `CHANGELOG.md`, runs the checks and verifies the packed tarball.
3. It pushes the release commit and the `v<version>` tag to `main`, stages the package on npm with provenance, and creates the GitHub release.
4. The staged version is not public yet. Check it, then approve it with 2FA in the **Staged Packages** tab of your npmjs.com account, or with the CLI:

   ```sh
   npm stage list eslint-plugin-file-contract
   npm stage approve <stage-id>   # asks for 2FA
   ```

   Before approving, check that the version and the time match the run you started, and that the changes match the release notes.
   To look inside, download the staged tarball (Inspect on npmjs.com, or `npm stage download`) and compare it with the previous version.

If a run fails after the tag was pushed, re-run it: it resumes from the tag instead of bumping again.

### npm settings

The workflow publishes through npm [trusted publishing](https://docs.npmjs.com/trusted-publishers) and [staged publishing](https://docs.npmjs.com/cli/commands/npm-stage).
On npmjs.com, in the package settings:

- Trusted Publisher: GitHub Actions, this repository, workflow `release.yml`, environment `npm`. Under Allowed actions, clear both "Allow npm publish" and "Allow npm dist-tag", so the workflow can only stage.
- Publishing access: "Require two-factor authentication and disallow tokens".

With these settings, a compromised GitHub account or workflow can at most stage a version; publishing it still needs the maintainer's npm 2FA.

## Code scanning

`.github/workflows/codeql.yml` runs CodeQL with the `security-extended` queries on every pull request, on pushes to `main` and weekly.
It analyzes the TypeScript sources and the GitHub Actions workflows, and the results appear in the Security tab and on the pull request.

In the repository settings:

- Code security → Code scanning → CodeQL analysis: keep "Default setup" off. GitHub rejects the workflow's uploads while it is on.
- Rules → Rulesets: target `main` and enable "Require code scanning results" with the tool `CodeQL`, "Security alerts" at "High or higher" and "Alerts" at "Errors", so a pull request that adds such an alert cannot be merged.
