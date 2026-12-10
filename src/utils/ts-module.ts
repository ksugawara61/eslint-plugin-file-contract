import { createRequire } from "node:module";
import { dirname } from "node:path";
import type * as TS from "typescript";

export type Ts = typeof TS;

type CachedSourceFile = { file: TS.SourceFile; modifiedAt: number };

export type ImportTarget = { importedName: string; source: string };

type NamedSpecifier = TS.ExportSpecifier | TS.ImportSpecifier;

const typescriptHolder: { ts?: Ts } = {};

const compilerOptionsCache = new Map<string, TS.CompilerOptions>();

const sourceFileCache = new Map<string, CachedSourceFile>();

/** Packages that provide the compiler API, in the order they are tried */
const COMPILER_API_PACKAGES = ["typescript", "@typescript/typescript6"];

const TYPESCRIPT_REQUIRED =
  "eslint-plugin-file-contract: the propFunctions, propValues and returnFunctions options need the TypeScript compiler API. Install `typescript` 5.x or 6.x as a dev dependency, or with TypeScript 7 also install `@typescript/typescript6`.";

type RequireModule = (name: string) => unknown;

const hasCompilerApi = (module: unknown): module is Ts =>
  typeof (module as Partial<Ts> | undefined)?.createSourceFile === "function";

const describeFound = (found: unknown[]) =>
  found
    .map((module) => (module as { version?: unknown }).version)
    .filter((version) => typeof version === "string")
    .map((version) => `typescript ${version}`)
    .join(", ");

/**
 * Picks the first package with the compiler API.
 * TypeScript 7 (the native port) ships no compiler API in `typescript`,
 * so it falls back to `@typescript/typescript6`, which reexports the TypeScript 6 API.
 */
export const pickTypeScript = (requireModule: RequireModule): Ts => {
  const found: unknown[] = [];
  const errors: unknown[] = [];
  for (const name of COMPILER_API_PACKAGES) {
    try {
      const module = requireModule(name);
      if (hasCompilerApi(module)) return module;
      found.push(module);
    } catch (error) {
      errors.push(error);
    }
  }
  const foundText = describeFound(found);
  throw new Error(
    foundText
      ? `${TYPESCRIPT_REQUIRED} Found ${foundText}, which has no compiler API.`
      : TYPESCRIPT_REQUIRED,
    { cause: errors.length === 1 ? errors[0] : new AggregateError(errors) },
  );
};

export const loadTypeScript = (): Ts => {
  typescriptHolder.ts ??= pickTypeScript(createRequire(import.meta.url));
  return typescriptHolder.ts;
};

const fallbackOptions = (ts: Ts): TS.CompilerOptions => ({
  allowImportingTsExtensions: true,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
});

const readCompilerOptions = (ts: Ts, configPath: string) => {
  const { config, error } = ts.readConfigFile(configPath, ts.sys.readFile);
  if (error) return fallbackOptions(ts);
  const host: TS.ParseConfigHost = { ...ts.sys, readDirectory: () => [] };
  return ts.parseJsonConfigFileContent(config, host, dirname(configPath))
    .options;
};

/** Reads compiler options from the tsconfig nearest to filename (bundler resolution defaults when there is none) */
export const compilerOptionsFor = (ts: Ts, filename: string) => {
  const configPath = ts.findConfigFile(dirname(filename), ts.sys.fileExists);
  if (configPath === undefined) return fallbackOptions(ts);
  const cached = compilerOptionsCache.get(configPath);
  if (cached) return cached;
  const options = readCompilerOptions(ts, configPath);
  compilerOptionsCache.set(configPath, options);
  return options;
};

export const createSourceFile = (ts: Ts, fileName: string, text: string) =>
  ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true);

const loadSourceFile = (ts: Ts, fileName: string) => {
  const modifiedAt = ts.sys.getModifiedTime?.(fileName)?.getTime() ?? 0;
  const cached = sourceFileCache.get(fileName);
  if (cached?.modifiedAt === modifiedAt) return cached.file;
  const text = ts.sys.readFile(fileName);
  if (text === undefined) return undefined;
  const file = createSourceFile(ts, fileName, text);
  sourceFileCache.set(fileName, { file, modifiedAt });
  return file;
};

/**
 * Resolves a module imported from the file `from` with tsconfig and returns its SourceFile.
 * Returns undefined for node_modules and declaration files, which are not analyzed.
 */
export const resolveSourceFile = (
  ts: Ts,
  options: TS.CompilerOptions,
  from: TS.SourceFile,
  source: string,
) => {
  const { resolvedModule } = ts.resolveModuleName(
    source,
    from.fileName,
    options,
    ts.sys,
  );
  if (
    !resolvedModule ||
    resolvedModule.isExternalLibraryImport ||
    resolvedModule.extension === ts.Extension.Dts
  ) {
    return undefined;
  }
  return loadSourceFile(ts, resolvedModule.resolvedFileName);
};

const targetIn = (
  elements: readonly NamedSpecifier[],
  moduleSpecifier: TS.Expression | undefined,
  name: string,
  ts: Ts,
): ImportTarget | undefined => {
  if (!moduleSpecifier || !ts.isStringLiteral(moduleSpecifier)) {
    return undefined;
  }
  const element = elements.find((item) => item.name.text === name);
  return element
    ? {
        importedName: element.propertyName?.text ?? element.name.text,
        source: moduleSpecifier.text,
      }
    : undefined;
};

const namedSpecifiersOf = (
  ts: Ts,
  statement: TS.Statement,
): readonly NamedSpecifier[] => {
  if (ts.isImportDeclaration(statement)) {
    const bindings = statement.importClause?.namedBindings;
    return bindings && ts.isNamedImports(bindings) ? bindings.elements : [];
  }
  if (ts.isExportDeclaration(statement)) {
    const clause = statement.exportClause;
    return clause && ts.isNamedExports(clause) ? clause.elements : [];
  }
  return [];
};

/** Finds the module and original name that file imports (or re-exports by name) as name */
export const importTargetIn = (
  ts: Ts,
  file: TS.SourceFile,
  name: string,
): ImportTarget | undefined =>
  file.statements
    .map((statement) =>
      ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement)
        ? targetIn(
            namedSpecifiersOf(ts, statement),
            statement.moduleSpecifier,
            name,
            ts,
          )
        : undefined,
    )
    .find((item) => item !== undefined);
