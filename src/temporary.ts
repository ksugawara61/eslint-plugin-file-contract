import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { AllowedFilesOptions } from "./rules/allowed-files.ts";
import type { FileContractOptions } from "./rules/file-contract.ts";
import type { FilesPerDirectoryOptions } from "./rules/files-per-directory.ts";

/**
 * One entry of a temporary config.
 * An entry with only `ignores` ignores those files everywhere, as in ESLint's flat config.
 */
export type TemporaryConfigEntry = {
  allowedFiles?: AllowedFilesOptions;
  fileContract?: FileContractOptions;
  files?: string[];
  filesPerDirectory?: FilesPerDirectoryOptions;
  ignores?: string[];
};

export type TemporaryConfig = TemporaryConfigEntry[];

export const CONFIG_FILES = [
  "file-contract.config.mjs",
  "file-contract.config.js",
  "file-contract.config.json",
];

const ENTRY_KEYS = new Set([
  "allowedFiles",
  "fileContract",
  "files",
  "filesPerDirectory",
  "ignores",
]);

const RULE_KEYS = [
  "fileContract",
  "allowedFiles",
  "filesPerDirectory",
] as const;

const LINTED_FILES = ["**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"];

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === "string");

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Checks the shape of a temporary config. The rule options are checked later by the rules' schemas. */
export const validateTemporaryConfig = (config: unknown): TemporaryConfig => {
  if (!Array.isArray(config)) {
    throw new TypeError(
      "The config must be an array of entries, such as [{ files: [...], fileContract: {...} }].",
    );
  }
  config.forEach((entry: unknown, index) => {
    const at = `config[${index}]`;
    if (!isObject(entry)) throw new TypeError(`${at} must be an object.`);
    for (const key of Object.keys(entry)) {
      if (!ENTRY_KEYS.has(key)) {
        throw new TypeError(
          `${at} has an unknown key "${key}". Use files, ignores, fileContract, allowedFiles and filesPerDirectory.`,
        );
      }
    }
    if (entry.files !== undefined && !isStringArray(entry.files)) {
      throw new TypeError(`${at}.files must be an array of globs.`);
    }
    if (entry.ignores !== undefined && !isStringArray(entry.ignores)) {
      throw new TypeError(`${at}.ignores must be an array of globs.`);
    }
    const hasRule = RULE_KEYS.some((key) => entry[key] !== undefined);
    if (hasRule && entry.files === undefined) {
      throw new TypeError(
        `${at} needs files, the globs of the files its rules apply to.`,
      );
    }
    if (!hasRule && entry.ignores === undefined) {
      throw new TypeError(
        `${at} needs fileContract, allowedFiles or filesPerDirectory, or only ignores to ignore files.`,
      );
    }
    for (const key of RULE_KEYS) {
      if (entry[key] !== undefined && !isObject(entry[key])) {
        throw new TypeError(`${at}.${key} must be an object.`);
      }
    }
  });
  return config as TemporaryConfig;
};

type FlatConfigEntry = Record<string, unknown>;

/**
 * Turns a temporary config into an ESLint flat config that needs nothing from the project:
 * the plugin and the parser are passed in, and inline config comments are ignored.
 */
export const toFlatConfig = (
  config: TemporaryConfig,
  { parser, plugin }: { parser: unknown; plugin: unknown },
): FlatConfigEntry[] => [
  {
    files: LINTED_FILES,
    languageOptions: {
      parser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    linterOptions: { reportUnusedDisableDirectives: "off" },
    plugins: { "file-contract": plugin },
  },
  ...config.map((entry) => {
    const rules: Record<string, unknown> = {};
    if (entry.fileContract) {
      rules["file-contract/file-contract"] = ["error", entry.fileContract];
    }
    if (entry.allowedFiles) {
      rules["file-contract/allowed-files"] = ["error", entry.allowedFiles];
    }
    if (entry.filesPerDirectory) {
      rules["file-contract/files-per-directory"] = [
        "error",
        entry.filesPerDirectory,
      ];
    }
    const flat: FlatConfigEntry = {};
    if (entry.files) flat.files = entry.files;
    if (entry.ignores) flat.ignores = entry.ignores;
    if (Object.keys(rules).length > 0) flat.rules = rules;
    return flat;
  }),
];

/** Finds the config: the given path, or the first of CONFIG_FILES in cwd. */
export const findConfigFile = (
  cwd: string,
  given: string | undefined,
): string => {
  if (given !== undefined) {
    const path = resolve(cwd, given);
    if (!existsSync(path)) throw new Error(`Config file not found: ${path}`);
    return path;
  }
  const found = CONFIG_FILES.map((name) => join(cwd, name)).find((path) =>
    existsSync(path),
  );
  if (!found) {
    throw new Error(
      `No config file found in ${cwd}. Create ${CONFIG_FILES[0]}, or pass one with --config.`,
    );
  }
  return found;
};

export const loadConfigFile = async (path: string): Promise<unknown> => {
  if (path.endsWith(".json")) {
    return JSON.parse(await readFile(path, "utf8")) as unknown;
  }
  const module = (await import(pathToFileURL(path).href)) as {
    default?: unknown;
  };
  return module.default;
};

/**
 * Imports a package that the temporary mode needs but the project may not have.
 * It is looked up next to this plugin first (as with `npx -p`), then in the project.
 */
export const importPeer = async <T>(name: string, cwd: string): Promise<T> => {
  const candidates = [
    () => createRequire(import.meta.url).resolve(name),
    () => createRequire(join(cwd, "package.json")).resolve(name),
  ];
  for (const candidate of candidates) {
    let path: string;
    try {
      path = candidate();
    } catch {
      continue;
    }
    return (await import(pathToFileURL(path).href)) as T;
  }
  throw new Error(
    `The temporary mode needs the \`${name}\` package. Run it with npx, which installs it for this run only:\n` +
      "  npx -p eslint -p @typescript-eslint/parser -p eslint-plugin-file-contract file-contract",
  );
};
