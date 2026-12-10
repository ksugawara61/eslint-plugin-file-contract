import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const fixture = join(root, "test/e2e/fixture");

const EXPECTED = [
  [
    "src/features/menu/helper.ts",
    "allowed-files",
    '"menu/helper.ts" is not allowed in src/features. Allowed files: */index.tsx, */service.ts.',
  ],
  [
    "src/features/menu/index.tsx",
    "file-contract",
    "In feature index.tsx, the function prop close (declared in service.ts) of function Menu must be named on*.",
  ],
  [
    "src/features/menu/service.ts",
    "file-contract",
    'feature service.ts cannot import "swr". Allowed imports: react.',
  ],
];

const run = (bin, args) => {
  const result = spawnSync(join(root, "node_modules/.bin", bin), args, {
    cwd: fixture,
    encoding: "utf8",
  });
  assert.equal(result.error, undefined);
  return result;
};

const sorted = (reports) =>
  reports.toSorted((a, b) => a.join("\n").localeCompare(b.join("\n")));

test("oxlint loads the built plugin through jsPlugins", () => {
  const { status, stdout } = run("oxlint", ["--format", "json"]);
  const reports = JSON.parse(stdout).diagnostics.map((diagnostic) => [
    diagnostic.filename,
    diagnostic.code.replace(/^file-contract\((.+)\)$/, "$1"),
    diagnostic.message,
  ]);
  assert.deepEqual(sorted(reports), EXPECTED);
  assert.equal(status, 1);
});

test("ESLint loads the built plugin through flat config", () => {
  const { status, stdout } = run("eslint", ["--format", "json", "."]);
  const reports = JSON.parse(stdout).flatMap((file) =>
    file.messages.map((message) => [
      file.filePath.slice(fixture.length + 1).replaceAll("\\", "/"),
      message.ruleId.replace(/^file-contract\//, ""),
      message.message,
    ]),
  );
  assert.deepEqual(sorted(reports), EXPECTED);
  assert.equal(status, 1);
});
