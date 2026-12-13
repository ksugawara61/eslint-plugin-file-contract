import type { ESTree } from "@oxlint/plugins";

type ObjectMember = ESTree.ObjectMethodProperty | ESTree.ObjectProperty;
import {
  descendants,
  enclosingFunction,
  type FunctionNode,
  isFunction,
  isIdentifier,
  type Node,
} from "./ast.ts";
import { HOOK_NAME } from "./hook-return.ts";
import { unwrapExpression } from "./object-size.ts";

export type ReturnedFunction = { name: string; node: Node };

export type FunctionHookResolver = (hookName: string) => boolean;

const SETTER_HOOKS = new Set(["useReducer", "useState"]);

const returnedObjects = (fn: FunctionNode): ESTree.ObjectExpression[] => {
  const { body } = fn;
  if (!body) return [];
  if (body.type !== "BlockStatement") {
    return body.type === "ObjectExpression" ? [body] : [];
  }
  return descendants(body).flatMap((node) =>
    node.type === "ReturnStatement" &&
    node.argument?.type === "ObjectExpression" &&
    enclosingFunction(node) === fn
      ? [node.argument]
      : [],
  );
};

const calleeName = (node: Node): string | undefined =>
  node.type === "CallExpression" && isIdentifier(node.callee)
    ? node.callee.name
    : undefined;

const isFunctionCall = (
  call: ESTree.CallExpression,
  isFunctionHook: FunctionHookResolver,
) => {
  const name = calleeName(call);
  if (name === undefined) return false;
  if (name === "useCallback") {
    const [callback] = call.arguments;
    return callback !== undefined && isFunction(callback);
  }
  return HOOK_NAME.test(name) && isFunctionHook(name);
};

const isFunctionInit = (
  init: Node | null | undefined,
  isFunctionHook: FunctionHookResolver,
): boolean =>
  init !== null &&
  init !== undefined &&
  (isFunction(init) ||
    (init.type === "CallExpression" && isFunctionCall(init, isFunctionHook)));

const setterName = (declarator: ESTree.VariableDeclarator) => {
  const { id, init } = declarator;
  if (id.type !== "ArrayPattern" || !init) return undefined;
  const hook = calleeName(init);
  if (hook === undefined || !SETTER_HOOKS.has(hook)) return undefined;
  const setter = id.elements[1];
  return isIdentifier(setter) ? setter.name : undefined;
};

const declaredFunctionNames = (
  node: Node,
  isFunctionHook: FunctionHookResolver,
): string[] => {
  if (node.type === "FunctionDeclaration") return node.id ? [node.id.name] : [];
  if (node.type !== "VariableDeclarator") return [];
  if (isIdentifier(node.id)) {
    return isFunctionInit(node.init, isFunctionHook) ? [node.id.name] : [];
  }
  const setter = setterName(node);
  return setter === undefined ? [] : [setter];
};

const localFunctionNames = (
  fn: FunctionNode,
  isFunctionHook: FunctionHookResolver,
): string[] =>
  (fn.body ? descendants(fn.body) : []).flatMap((node) =>
    enclosingFunction(node) === fn
      ? declaredFunctionNames(node, isFunctionHook)
      : [],
  );

const keyName = (property: ObjectMember): string | null => {
  if (property.computed) return null;
  if (property.key.type === "Identifier") return property.key.name;
  return property.key.type === "Literal" &&
    typeof property.key.value === "string"
    ? property.key.value
    : null;
};

const isFunctionValue = (
  property: ObjectMember,
  functionNames: ReadonlySet<string>,
  isFunctionHook: FunctionHookResolver,
) =>
  property.method ||
  isFunctionInit(property.value, isFunctionHook) ||
  (isIdentifier(property.value) && functionNames.has(property.value.name));

/**
 * Lists the function-valued properties of object literals a function returns.
 * Functions are function expressions, methods, `useCallback(() => ...)`, calls to hooks returning functions,
 * identifiers of consts (or function declarations) assigned one of those inside the function or at the top level,
 * and the second element destructured from `useState` / `useReducer`.
 * isFunctionHook tells whether a hook returns a function.
 * Object literals nested in the returned object are looked into, so grouping does not hide a function.
 * Returns of nested functions, spreads and computed keys are ignored
 */
export const returnedFunctions = (
  fn: FunctionNode,
  fileFunctionNames: ReadonlySet<string>,
  isFunctionHook: FunctionHookResolver,
): ReturnedFunction[] => {
  const functionNames = new Set([
    ...fileFunctionNames,
    ...localFunctionNames(fn, isFunctionHook),
  ]);
  const functionsIn = (object: ESTree.ObjectExpression): ReturnedFunction[] =>
    object.properties.flatMap((property) => {
      if (property.type !== "Property") return [];
      const value = property.method ? null : unwrapExpression(property.value);
      if (value?.type === "ObjectExpression") return functionsIn(value);
      const name = keyName(property);
      return name !== null &&
        isFunctionValue(property, functionNames, isFunctionHook)
        ? [{ name, node: property }]
        : [];
    });
  return returnedObjects(fn).flatMap(functionsIn);
};
