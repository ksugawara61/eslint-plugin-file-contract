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

const spawn = (command, args) => {
  const result = spawnSync(command, args, { cwd: fixture, encoding: "utf8" });
  assert.equal(result.error, undefined);
  return result;
};

const run = (bin, args) => spawn(join(root, "node_modules/.bin", bin), args);

const sorted = (reports) =>
  reports.toSorted((a, b) => a.join("\n").localeCompare(b.join("\n")));

const oxlintReports = (stdout) =>
  JSON.parse(stdout).diagnostics.map((diagnostic) => [
    diagnostic.filename,
    diagnostic.code.replace(/^(?:file-contract|eslint)\((.+)\)$/, "$1"),
    diagnostic.message,
  ]);

test("oxlint loads the built plugin through jsPlugins", () => {
  const { status, stdout } = run("oxlint", ["--format", "json"]);
  assert.deepEqual(sorted(oxlintReports(stdout)), EXPECTED);
  assert.equal(status, 1);
});

const eslintReports = (stdout) =>
  JSON.parse(stdout).flatMap((file) =>
    file.messages.map((message) => [
      file.filePath.slice(fixture.length + 1).replaceAll("\\", "/"),
      message.ruleId.replace(/^file-contract\//, ""),
      message.message,
    ]),
  );

test("ESLint loads the built plugin through flat config", () => {
  const { status, stdout } = run("eslint", ["--format", "json", "."]);
  assert.deepEqual(sorted(eslintReports(stdout)), EXPECTED);
  assert.equal(status, 1);
});

test("the temporary mode checks a project without an ESLint config for the plugin", () => {
  const cli = join(root, "dist/cli.js");
  const { status, stdout } = spawn(process.execPath, [cli, "--format", "json"]);
  assert.deepEqual(sorted(eslintReports(stdout)), EXPECTED);
  assert.equal(status, 1);
});

test("the temporary mode exits with 2 when the config is missing", () => {
  const cli = join(root, "dist/cli.js");
  const { status, stderr } = spawn(process.execPath, [
    cli,
    "--config",
    "missing.mjs",
  ]);
  assert.match(stderr, /Config file not found/);
  assert.equal(status, 2);
});

test("the temporary mode applies the size limits with ESLint core rules and the plugin's rules", () => {
  const cli = join(root, "dist/cli.js");
  const { status, stdout } = spawn(process.execPath, [
    cli,
    "--config",
    "limits.config.mjs",
    "--format",
    "json",
  ]);
  const rules = new Set(
    eslintReports(stdout).map(([file, rule]) => `${file} ${rule}`),
  );
  assert.deepEqual(
    [...rules].toSorted(),
    [
      "complexity",
      "max-lines",
      "max-lines-per-function",
      "max-param-properties",
      "max-params",
      "max-return-properties",
    ].map((rule) => `src/features/menu/service.ts ${rule}`),
  );
  assert.equal(status, 1);
});

const LIMIT_RULES = [
  "complexity",
  "max-lines",
  "max-lines-per-function",
  "max-param-properties",
  "max-params",
  "max-return-properties",
].map((rule) => `src/features/menu/service.ts ${rule}`);

const ruleSet = (reports) =>
  [...new Set(reports.map(([file, rule]) => `${file} ${rule}`))].toSorted();

test("the temporary mode runs oxlint with --engine oxlint", () => {
  const cli = join(root, "dist/cli.js");
  const { status, stdout } = spawn(process.execPath, [
    cli,
    "--engine",
    "oxlint",
    "--format",
    "json",
  ]);
  assert.deepEqual(sorted(oxlintReports(stdout)), EXPECTED);
  assert.equal(status, 1);
});

test("the temporary mode applies the size limits with oxlint's built-in rules", () => {
  const cli = join(root, "dist/cli.js");
  const { status, stdout } = spawn(process.execPath, [
    cli,
    "--engine",
    "oxlint",
    "--config",
    "limits.config.mjs",
    "--format",
    "json",
  ]);
  assert.deepEqual(ruleSet(oxlintReports(stdout)), LIMIT_RULES);
  assert.equal(status, 1);
});

test("the temporary mode exits with 2 on an unknown engine", () => {
  const cli = join(root, "dist/cli.js");
  const { status, stderr } = spawn(process.execPath, [
    cli,
    "--engine",
    "biome",
  ]);
  assert.match(stderr, /Unknown engine "biome"/);
  assert.equal(status, 2);
});

const EXPECTED_JA = [
  [
    "src/features/menu/helper.ts",
    "allowed-files",
    'src/features に "menu/helper.ts" は置けません。置けるのは */index.tsx, */service.ts だけです。',
  ],
  [
    "src/features/menu/index.tsx",
    "file-contract",
    "feature index.tsx では関数 Menu の props の関数 close（service.ts で宣言） の名前を on* にしてください。",
  ],
  [
    "src/features/menu/service.ts",
    "file-contract",
    'feature service.ts では "swr" を import できません。import できるのは react です。',
  ],
];

test("the temporary mode passes a settings entry to every rule with ESLint", () => {
  const cli = join(root, "dist/cli.js");
  const { status, stdout } = spawn(process.execPath, [
    cli,
    "--config",
    "locale.config.mjs",
    "--format",
    "json",
  ]);
  assert.deepEqual(sorted(eslintReports(stdout)), EXPECTED_JA);
  assert.equal(status, 1);
});

test("the temporary mode passes a settings entry to every rule with oxlint", () => {
  const cli = join(root, "dist/cli.js");
  const { status, stdout } = spawn(process.execPath, [
    cli,
    "--engine",
    "oxlint",
    "--config",
    "locale.config.mjs",
    "--format",
    "json",
  ]);
  assert.deepEqual(sorted(oxlintReports(stdout)), EXPECTED_JA);
  assert.equal(status, 1);
});

const EXPECTED_GROUPS = EXPECTED.map(([file, rule, message]) => [
  file,
  rule,
  message.replace("Allowed imports: react.", "Allowed imports: react (react)."),
]);

for (const engine of ["eslint", "oxlint"]) {
  test(`the temporary mode passes import and export groups in settings to file-contract with ${engine}`, () => {
    const cli = join(root, "dist/cli.js");
    const { status, stdout } = spawn(process.execPath, [
      cli,
      "--engine",
      engine,
      "--config",
      "groups.config.mjs",
      "--format",
      "json",
    ]);
    const reports =
      engine === "eslint" ? eslintReports(stdout) : oxlintReports(stdout);
    assert.deepEqual(sorted(reports), EXPECTED_GROUPS);
    assert.equal(status, 1);
  });
}
