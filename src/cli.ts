#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import type { ESLint as ESLintClass } from "eslint";
import plugin from "./index.ts";
import {
  CONFIG_FILES,
  type Engine,
  ENGINES,
  findConfigFile,
  importPeer,
  loadConfigFile,
  resolvePeer,
  type TemporaryConfig,
  toFlatConfig,
  toOxlintConfig,
  validateTemporaryConfig,
} from "./temporary.ts";

const HELP = `Usage: file-contract [options] [patterns...]

Checks files with the rules of eslint-plugin-file-contract and the size limits
complexity, max-lines, max-lines-per-function and max-params,
without installing or configuring the plugin in the project. Rules come from a temporary config;
the project's own ESLint config and inline eslint comments are ignored.

  npx -p eslint -p @typescript-eslint/parser -p eslint-plugin-file-contract \\
    file-contract src
  npx -p oxlint -p eslint-plugin-file-contract file-contract --engine oxlint src

Options:
  -c, --config <path>   Temporary config. Default: ${CONFIG_FILES.join(", ")}
  -e, --engine <name>   Linter to run: eslint (default) or oxlint
  -f, --format <name>   Output format of the linter, such as stylish or json
  -h, --help            Show this help

Exit codes: 0 no reports, 1 reports found, 2 error.
`;

type EslintModule = {
  default?: { ESLint?: typeof ESLintClass };
  ESLint?: typeof ESLintClass;
};

type ParserModule = { default?: unknown };

type Run = {
  config: TemporaryConfig;
  cwd: string;
  format: string | undefined;
  patterns: string[];
};

const runEslint = async ({ config, cwd, format, patterns }: Run) => {
  const eslintModule = await importPeer<EslintModule>("eslint", cwd);
  const ESLint = eslintModule.ESLint ?? eslintModule.default?.ESLint;
  if (!ESLint) throw new Error("The installed eslint has no ESLint class.");
  const parserModule = await importPeer<ParserModule>(
    "@typescript-eslint/parser",
    cwd,
  );
  const parser = parserModule.default ?? parserModule;

  const eslint = new ESLint({
    allowInlineConfig: false,
    cwd,
    overrideConfig: toFlatConfig(config, {
      parser,
      plugin,
    }) as ESLintClass.Options["overrideConfig"],
    overrideConfigFile: true,
    warnIgnored: false,
  });
  const results = await eslint.lintFiles(
    patterns.length > 0 ? patterns : ["."],
  );
  const formatter = await eslint.loadFormatter(format ?? "stylish");
  const output = await formatter.format(results);
  if (output)
    process.stdout.write(output.endsWith("\n") ? output : `${output}\n`);
  return results.some((result) => result.errorCount > 0) ? 1 : 0;
};

/**
 * Runs the oxlint CLI with a config written to a temporary directory, loading this plugin through jsPlugins.
 * Nested configs in the project are not read.
 */
const runOxlint = ({ config, cwd, format, patterns }: Run) => {
  const packageJson = resolvePeer("oxlint/package.json", cwd, "oxlint");
  const bin = join(dirname(packageJson), "bin/oxlint");
  const pluginPath = join(dirname(fileURLToPath(import.meta.url)), "index.js");
  const directory = mkdtempSync(join(tmpdir(), "file-contract-"));
  try {
    const configPath = join(directory, ".oxlintrc.json");
    writeFileSync(
      configPath,
      JSON.stringify(toOxlintConfig(config, { cwd, pluginPath })),
    );
    const result = spawnSync(
      process.execPath,
      [
        bin,
        "--config",
        configPath,
        "--disable-nested-config",
        ...(format ? ["--format", format] : []),
        ...patterns,
      ],
      { cwd, stdio: "inherit" },
    );
    if (result.error) throw result.error;
    return result.status === 0 || result.status === 1 ? result.status : 2;
  } finally {
    rmSync(directory, { force: true, recursive: true });
  }
};

const isEngine = (value: string): value is Engine =>
  (ENGINES as readonly string[]).includes(value);

const main = async (): Promise<number> => {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      config: { short: "c", type: "string" },
      engine: { default: "eslint", short: "e", type: "string" },
      format: { short: "f", type: "string" },
      help: { short: "h", type: "boolean" },
    },
  });
  if (values.help) {
    process.stdout.write(HELP);
    return 0;
  }
  const { engine } = values;
  if (!isEngine(engine)) {
    throw new Error(`Unknown engine "${engine}". Use ${ENGINES.join(" or ")}.`);
  }
  const cwd = process.cwd();
  const configFile = findConfigFile(cwd, values.config);
  const run: Run = {
    config: validateTemporaryConfig(await loadConfigFile(configFile)),
    cwd,
    format: values.format,
    patterns: positionals,
  };
  return engine === "oxlint" ? runOxlint(run) : runEslint(run);
};

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    process.stderr.write(
      `file-contract: ${error instanceof Error ? error.message : String(error)}\n`,
    );
    process.exitCode = 2;
  },
);
