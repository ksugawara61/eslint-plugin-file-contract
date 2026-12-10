import type * as TS from "typescript";
import {
  compilerOptionsFor,
  createSourceFile,
  importTargetIn,
  loadTypeScript,
  resolveSourceFile,
  type Ts,
} from "./ts-module.ts";

type FunctionLike =
  | TS.ArrowFunction
  | TS.FunctionDeclaration
  | TS.FunctionExpression;

type Analysis = {
  depth: number;
  file: TS.SourceFile;
  options: TS.CompilerOptions;
  ts: Ts;
};

const MAX_DEPTH = 8;

export const HOOK_NAME = /^use[A-Z0-9]/;

const isFunctionLike = (ts: Ts, node: TS.Node): node is FunctionLike =>
  ts.isArrowFunction(node) ||
  ts.isFunctionExpression(node) ||
  ts.isFunctionDeclaration(node);

const unwrap = (ts: Ts, node: TS.Expression): TS.Expression =>
  ts.isParenthesizedExpression(node) ||
  ts.isAsExpression(node) ||
  ts.isSatisfiesExpression(node) ||
  ts.isNonNullExpression(node)
    ? unwrap(ts, node.expression)
    : node;

const ownDescendants = (ts: Ts, root: TS.Node): TS.Node[] =>
  root
    .getChildren()
    .flatMap((child) =>
      isFunctionLike(ts, child)
        ? [child]
        : [child, ...ownDescendants(ts, child)],
    );

type Binding = { fn: FunctionLike } | { init: TS.Expression };

const bindingIn = (
  ts: Ts,
  nodes: TS.Node[],
  name: string,
): Binding | undefined => {
  const found = nodes.find(
    (node) =>
      (ts.isFunctionDeclaration(node) && node.name?.text === name) ||
      (ts.isVariableDeclaration(node) &&
        ts.isIdentifier(node.name) &&
        node.name.text === name &&
        node.initializer !== undefined),
  );
  if (found === undefined) return undefined;
  if (ts.isFunctionDeclaration(found)) return { fn: found };
  return ts.isVariableDeclaration(found) && found.initializer
    ? { init: found.initializer }
    : undefined;
};

const topLevelNodes = (ts: Ts, file: TS.SourceFile) =>
  file.statements.flatMap((statement): TS.Node[] => {
    if (ts.isFunctionDeclaration(statement)) return [statement];
    return ts.isVariableStatement(statement)
      ? [...statement.declarationList.declarations]
      : [];
  });

const returnedExpressions = (ts: Ts, fn: FunctionLike) => {
  const { body } = fn;
  if (body === undefined) return [];
  if (!ts.isBlock(body)) return [body];
  return ownDescendants(ts, body).flatMap((node) =>
    ts.isReturnStatement(node) ? [node.expression] : [],
  );
};

const deeper = (analysis: Analysis, file = analysis.file): Analysis => ({
  ...analysis,
  depth: analysis.depth + 1,
  file,
});

const hookReturnsFunction = (name: string, analysis: Analysis): boolean => {
  const { depth, file, ts } = analysis;
  if (depth > MAX_DEPTH) return false;
  const binding = bindingIn(ts, topLevelNodes(ts, file), name);
  if (binding) {
    const fn = "fn" in binding ? binding.fn : unwrap(ts, binding.init);
    return isFunctionLike(ts, fn) && functionReturnsFunction(fn, analysis);
  }
  const target = importTargetIn(ts, file, name);
  if (!target) return false;
  const resolved = resolveSourceFile(ts, analysis.options, file, target.source);
  return resolved
    ? hookReturnsFunction(target.importedName, deeper(analysis, resolved))
    : false;
};

const identifierIsFunction = (
  name: string,
  scope: FunctionLike | undefined,
  analysis: Analysis,
): boolean => {
  const { file, ts } = analysis;
  const local = scope?.body
    ? bindingIn(ts, ownDescendants(ts, scope.body), name)
    : undefined;
  const binding = local ?? bindingIn(ts, topLevelNodes(ts, file), name);
  if (!binding) return false;
  if ("fn" in binding) return true;
  return expressionIsFunction(
    binding.init,
    local ? scope : undefined,
    deeper(analysis),
  );
};

const callIsFunction = (
  call: TS.CallExpression,
  analysis: Analysis,
): boolean => {
  const { ts } = analysis;
  if (!ts.isIdentifier(call.expression)) return false;
  const callee = call.expression.text;
  if (callee === "useCallback") {
    const [callback] = call.arguments;
    return callback !== undefined && isFunctionLike(ts, unwrap(ts, callback));
  }
  return (
    HOOK_NAME.test(callee) && hookReturnsFunction(callee, deeper(analysis))
  );
};

const expressionIsFunction = (
  expression: TS.Expression,
  scope: FunctionLike | undefined,
  analysis: Analysis,
): boolean => {
  const { depth, ts } = analysis;
  if (depth > MAX_DEPTH) return false;
  const node = unwrap(ts, expression);
  if (isFunctionLike(ts, node)) return true;
  if (ts.isIdentifier(node)) {
    return identifierIsFunction(node.text, scope, analysis);
  }
  return ts.isCallExpression(node) && callIsFunction(node, analysis);
};

const functionReturnsFunction = (
  fn: FunctionLike,
  analysis: Analysis,
): boolean => {
  const expressions = returnedExpressions(analysis.ts, fn);
  return (
    expressions.length > 0 &&
    expressions.every(
      (expression) =>
        expression !== undefined &&
        expressionIsFunction(expression, fn, analysis),
    )
  );
};

/**
 * Creates a resolver that tells whether a hook (a function starting with `use`) called in filename returns a function.
 * Hook definitions are looked up in the same file or in imports resolved with tsconfig, following re-exports.
 * Hooks in node_modules and declaration files cannot be analyzed, so they are treated as not returning functions.
 * Types are not inferred: a hook returns a function only when its return is a function expression, `useCallback`, a call to a hook returning a function,
 * or a variable assigned one of those
 */
export const createHookReturnResolver = (
  filename: string,
  sourceText: string,
) => {
  const results = new Map<string, boolean>();
  const analysisHolder: { analysis?: Analysis } = {};
  const analysisOf = () => {
    if (analysisHolder.analysis) return analysisHolder.analysis;
    const ts = loadTypeScript();
    analysisHolder.analysis = {
      depth: 0,
      file: createSourceFile(ts, filename, sourceText),
      options: compilerOptionsFor(ts, filename),
      ts,
    };
    return analysisHolder.analysis;
  };
  return (hookName: string): boolean => {
    const cached = results.get(hookName);
    if (cached !== undefined) return cached;
    const result = hookReturnsFunction(hookName, analysisOf());
    results.set(hookName, result);
    return result;
  };
};
