import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { Locale } from "./messages.ts";
import type { AllowedFilesOptions } from "./rules/allowed-files.ts";
import type { CognitiveComplexityOptions } from "./rules/cognitive-complexity.ts";
import type { FileContractOptions } from "./rules/file-contract.ts";
import type { FilesPerDirectoryOptions } from "./rules/files-per-directory.ts";
import type { MaxParamPropertiesOptions } from "./rules/max-param-properties.ts";
import type { MaxReturnPropertiesOptions } from "./rules/max-return-properties.ts";
import type { ExportGroups } from "./utils/export-groups.ts";
import type { ImportGroups } from "./utils/import-groups.ts";

/** Options of an ESLint core rule that takes a number or an object, such as `complexity`. */
export type CoreLimitOptions = number | Record<string, unknown>;

/**
 * Shared settings, such as `{ "file-contract": { locale: "ja" } }` for the message language of every rule,
 * or `importGroups` and `exportGroups` to name groups that `imports` and `exports` entries can allow by `{ group }`.
 */
export type TemporarySettings = {
  "file-contract"?: {
    exportGroups?: ExportGroups;
    importGroups?: ImportGroups;
    locale?: Locale;
  };
  [name: string]: unknown;
};

/**
 * One entry of a temporary config.
 * An entry with only `ignores` ignores those files everywhere, as in ESLint's flat config.
 * An entry with only `settings` sets them for every file.
 */
export type TemporaryConfigEntry = {
  allowedFiles?: AllowedFilesOptions;
  cognitiveComplexity?: CognitiveComplexityOptions;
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
  settings?: TemporarySettings;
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
  { key: "cognitiveComplexity", rule: "file-contract/cognitive-complexity" },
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

const ENTRY_KEYS = new Set(["files", "ignores", "settings", ...RULE_KEYS]);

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
          `${at} has an unknown key "${key}". Use files, ignores, settings, ${RULE_KEYS.join(", ")}.`,
        );
      }
    }
    if (entry.settings !== undefined) {
      if (!isObject(entry.settings)) {
        throw new TypeError(`${at}.settings must be an object.`);
      }
      // oxlint takes settings only at the top level of its config, so they cannot be limited to files.
      if (Object.keys(entry).length > 1) {
        throw new TypeError(
          `${at} has settings with other keys. Put settings in an entry of their own: they apply to every file.`,
        );
      }
      return;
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
        `${at} needs a rule (${RULE_KEYS.join(", ")}), only ignores to ignore files, or only settings.`,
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

/** The rules an entry turns on, as `{ [rule]: ["error", options] }`. */
const rulesOf = (entry: TemporaryConfigEntry): Record<string, unknown> => {
  const rules: Record<string, unknown> = {};
  for (const { key, rule } of RULES) {
    if (entry[key] !== undefined) rules[rule] = ["error", entry[key]];
  }
  return rules;
};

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
    if (entry.settings) return { settings: entry.settings };
    const rules = rulesOf(entry);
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

export type Engine = "eslint" | "oxlint";

export const ENGINES: readonly Engine[] = ["eslint", "oxlint"];

const NPX_HINT: Record<Engine, string> = {
  eslint:
    "npx -p eslint -p @typescript-eslint/parser -p eslint-plugin-file-contract file-contract",
  oxlint:
    "npx -p oxlint -p eslint-plugin-file-contract file-contract --engine oxlint",
};

/**
 * Resolves a package that the temporary mode needs but the project may not have.
 * It is looked up next to this plugin first (as with `npx -p`), then in the project.
 */
export const resolvePeer = (
  name: string,
  cwd: string,
  engine: Engine,
): string => {
  const candidates = [
    () => createRequire(import.meta.url).resolve(name),
    () => createRequire(join(cwd, "package.json")).resolve(name),
  ];
  for (const candidate of candidates) {
    try {
      return candidate();
    } catch {
      continue;
    }
  }
  throw new Error(
    `The temporary mode needs the \`${name.replace(/\/package\.json$/, "")}\` package. Run it with npx, which installs it for this run only:\n` +
      `  ${NPX_HINT[engine]}`,
  );
};

export const importPeer = async <T>(name: string, cwd: string): Promise<T> =>
  (await import(pathToFileURL(resolvePeer(name, cwd, "eslint")).href)) as T;

/** Rules oxlint turns on unless told otherwise, all of which the temporary mode turns off. */
const OXLINT_CATEGORIES = [
  "correctness",
  "nursery",
  "pedantic",
  "perf",
  "restriction",
  "style",
  "suspicious",
] as const;

/** oxlint reads globs relative to its config file, so they are anchored to cwd instead. */
const anchorGlob = (cwd: string, glob: string): string => {
  const negated = glob.startsWith("!");
  const pattern = negated ? glob.slice(1) : glob;
  const base = cwd.replaceAll("\\", "/").replace(/\/$/, "");
  const anchored = pattern.startsWith("/") ? pattern : `${base}/${pattern}`;
  return negated ? `!${anchored}` : anchored;
};

export type OxlintConfig = Record<string, unknown>;

/** Merges settings as ESLint merges them across flat config entries: objects deeply, later values winning. */
const mergeSettings = (
  base: Record<string, unknown>,
  next: Record<string, unknown>,
): Record<string, unknown> => {
  const merged = { ...base };
  for (const [key, value] of Object.entries(next)) {
    const current = merged[key];
    merged[key] =
      isObject(current) && isObject(value)
        ? mergeSettings(current, value)
        : value;
  }
  return merged;
};

/**
 * Turns a temporary config into an oxlint config that turns on only the configured rules.
 * The plugin is loaded from pluginPath through jsPlugins.
 * oxlint's overrides have no `ignores`, so only ignore-only entries may use it.
 */
export const toOxlintConfig = (
  config: TemporaryConfig,
  { cwd, pluginPath }: { cwd: string; pluginPath: string },
): OxlintConfig => {
  const anchor = (globs: string[]) =>
    globs.map((glob) => anchorGlob(cwd, glob));
  const ignorePatterns: string[] = [];
  const overrides: Record<string, unknown>[] = [];
  let settings: Record<string, unknown> = {};
  config.forEach((entry, index) => {
    if (entry.settings) {
      settings = mergeSettings(settings, entry.settings);
      return;
    }
    const rules = rulesOf(entry);
    if (Object.keys(rules).length === 0) {
      ignorePatterns.push(...anchor(entry.ignores ?? []));
      return;
    }
    if (entry.ignores) {
      throw new TypeError(
        `config[${index}] has both rules and ignores, which oxlint cannot express. Narrow its files, or run with --engine eslint.`,
      );
    }
    overrides.push({ files: anchor(entry.files ?? []), rules });
  });
  return {
    categories: Object.fromEntries(
      OXLINT_CATEGORIES.map((category) => [category, "off"]),
    ),
    ignorePatterns,
    jsPlugins: [pluginPath],
    overrides,
    plugins: [],
    ...(Object.keys(settings).length > 0 && { settings }),
  };
};
