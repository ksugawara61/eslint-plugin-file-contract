#!/usr/bin/env node
import { parseArgs } from "node:util";
import type { ESLint as ESLintClass } from "eslint";
import plugin from "./index.ts";
import {
  CONFIG_FILES,
  findConfigFile,
  importPeer,
  loadConfigFile,
  toFlatConfig,
  validateTemporaryConfig,
} from "./temporary.ts";

const HELP = `Usage: file-contract [options] [patterns...]

Checks files with the rules of eslint-plugin-file-contract and the size limits
complexity, max-lines, max-lines-per-function and max-params,
without installing or configuring the plugin in the project. Rules come from a temporary config;
the project's own ESLint config and inline eslint comments are ignored.

  npx -p eslint -p @typescript-eslint/parser -p eslint-plugin-file-contract \\
    file-contract src

Options:
  -c, --config <path>   Temporary config. Default: ${CONFIG_FILES.join(", ")}
  -f, --format <name>   ESLint formatter, such as stylish (default) or json
  -h, --help            Show this help

Exit codes: 0 no reports, 1 reports found, 2 error.
`;

type EslintModule = {
  default?: { ESLint?: typeof ESLintClass };
  ESLint?: typeof ESLintClass;
};

type ParserModule = { default?: unknown };

const main = async (): Promise<number> => {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      config: { short: "c", type: "string" },
      format: { default: "stylish", short: "f", type: "string" },
      help: { short: "h", type: "boolean" },
    },
  });
  if (values.help) {
    process.stdout.write(HELP);
    return 0;
  }
  const cwd = process.cwd();
  const configFile = findConfigFile(cwd, values.config);
  const config = validateTemporaryConfig(await loadConfigFile(configFile));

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
    positionals.length > 0 ? positionals : ["."],
  );
  const formatter = await eslint.loadFormatter(values.format);
  const output = await formatter.format(results);
  if (output)
    process.stdout.write(output.endsWith("\n") ? output : `${output}\n`);
  return results.some((result) => result.errorCount > 0) ? 1 : 0;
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
