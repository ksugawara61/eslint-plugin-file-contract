import type * as TS from "typescript";
import {
  compilerOptionsFor,
  createSourceFile,
  importTargetIn,
  loadTypeScript,
  resolveSourceFile,
  type Ts,
} from "./ts-module.ts";

export type Analysis = {
  depth: number;
  options: TS.CompilerOptions;
  root: TS.SourceFile;
  ts: Ts;
};

type TypeDeclaration = TS.InterfaceDeclaration | TS.TypeAliasDeclaration;

export type ResolvedType = {
  declaration: TypeDeclaration;
  file: TS.SourceFile;
};

export const MAX_DEPTH = 8;

export const deeper = (analysis: Analysis): Analysis => ({
  ...analysis,
  depth: analysis.depth + 1,
});

export const createAnalysis = (
  filename: string,
  sourceText: string,
): Analysis => {
  const ts = loadTypeScript();
  return {
    depth: 0,
    options: compilerOptionsFor(ts, filename),
    root: createSourceFile(ts, filename, sourceText),
    ts,
  };
};

const declarationIn = (ts: Ts, file: TS.SourceFile, name: string) =>
  file.statements.find(
    (statement): statement is TypeDeclaration =>
      (ts.isTypeAliasDeclaration(statement) ||
        ts.isInterfaceDeclaration(statement)) &&
      statement.name.text === name,
  );

/**
 * Finds the declaration (type alias or interface) of the type name visible in file.
 * Outside the file, it follows imports (re-exports included) resolved with tsconfig.
 */
export const resolveTypeName = (
  name: string,
  file: TS.SourceFile,
  analysis: Analysis,
): ResolvedType | undefined => {
  const { depth, options, ts } = analysis;
  if (depth > MAX_DEPTH) return undefined;
  const declaration = declarationIn(ts, file, name);
  if (declaration) return { declaration, file };
  const target = importTargetIn(ts, file, name);
  if (!target) return undefined;
  const resolved = resolveSourceFile(ts, options, file, target.source);
  return resolved
    ? resolveTypeName(target.importedName, resolved, deeper(analysis))
    : undefined;
};
