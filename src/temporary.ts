import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { AllowedFilesOptions } from "./rules/allowed-files.ts";
import type { FileContractOptions } from "./rules/file-contract.ts";
import type { FilesPerDirectoryOptions } from "./rules/files-per-directory.ts";
import type { MaxParamPropertiesOptions } from "./rules/max-param-properties.ts";
import type { MaxReturnPropertiesOptions } from "./rules/max-return-properties.ts";

/** Options of an ESLint core rule that takes a number or an object, such as `complexity`. */
export type CoreLimitOptions = number | Record<string, unknown>;

/**
 * One entry of a temporary config.
 * An entry with only `ignores` ignores those files everywhere, as in ESLint's flat config.
 */
export type TemporaryConfigEntry = {
  allowedFiles?: AllowedFilesOptions;
  /** Options of ESLint's `complexity`. */
  complexity?: CoreLimitOptions;
  fileContract?: FileContractOptions;
  files?: string[];
  filesPerDirectory?: FilesPerDirectoryOptions;
  ignores?: string[];
  /** Options of ESLint's `max-lines`. */
  maxLines?: CoreLimitOptions;
  /** Options of ESLint's `max-lines-per-function`. */
  maxLinesPerFunction?: CoreLimitOptions;
  maxParamProperties?: MaxParamPropertiesOptions;
  /** Options of ESLint's `max-params`. */
  maxParams?: CoreLimitOptions;
  maxReturnProperties?: MaxReturnPropertiesOptions;
};

export type TemporaryConfig = TemporaryConfigEntry[];

export const CONFIG_FILES = [
  "file-contract.config.mjs",
  "file-contract.config.js",
  "file-contract.config.json",
];

/** Each rule key of an entry, the rule it turns on, and whether it also takes a number. */
const RULES = [
  { key: "fileContract", rule: "file-contract/file-contract" },
  { key: "allowedFiles", rule: "file-contract/allowed-files" },
  { key: "filesPerDirectory", rule: "file-contract/files-per-directory" },
  { key: "maxParamProperties", rule: "file-contract/max-param-properties" },
  { key: "maxReturnProperties", rule: "file-contract/max-return-properties" },
  { core: true, key: "complexity", rule: "complexity" },
  { core: true, key: "maxLines", rule: "max-lines" },
  { core: true, key: "maxLinesPerFunction", rule: "max-lines-per-function" },
  { core: true, key: "maxParams", rule: "max-params" },
] as const satisfies readonly {
  core?: boolean;
  key: keyof TemporaryConfigEntry;
  rule: string;
}[];

const RULE_KEYS: readonly string[] = RULES.map(({ key }) => key);

const ENTRY_KEYS = new Set(["files", "ignores", ...RULE_KEYS]);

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
          `${at} has an unknown key "${key}". Use files, ignores, ${RULE_KEYS.join(", ")}.`,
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
        `${at} needs a rule (${RULE_KEYS.join(", ")}), or only ignores to ignore files.`,
      );
    }
    for (const { key, ...rule } of RULES) {
      const value = entry[key];
      if (value === undefined || isObject(value)) continue;
      if ("core" in rule && typeof value === "number") continue;
      throw new TypeError(
        `${at}.${key} must be ${"core" in rule ? "a number or an object" : "an object"}.`,
      );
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
    for (const { key, rule } of RULES) {
      if (entry[key] !== undefined) rules[rule] = ["error", entry[key]];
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
