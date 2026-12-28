import type { ESTree } from "@oxlint/plugins";

export type Node = ESTree.Node;

export type FunctionNode = ESTree.ArrowFunctionExpression | ESTree.Function;

const isNode = (value: unknown): value is Node =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as { type?: unknown }).type === "string";

/** The direct child nodes of node, in source order */
export const childNodes = (node: Node): Node[] =>
  Object.entries(node).flatMap(([key, value]) => {
    if (key === "parent") return [];
    if (Array.isArray(value)) return value.filter(isNode);
    return isNode(value) ? [value] : [];
  });

/** Lists node and its descendants depth-first, in source order */
export const descendants = (node: Node): Node[] => [
  node,
  ...childNodes(node).flatMap(descendants),
];

const ancestors = (node: Node): Node[] => {
  const parent = (node as { parent?: Node | null }).parent;
  return parent ? [parent, ...ancestors(parent)] : [];
};

export const calleeText = (node: Node): string | null => {
  if (node.type === "Identifier") return node.name;
  if (
    node.type === "MemberExpression" &&
    !node.computed &&
    node.property.type === "Identifier"
  ) {
    const object = calleeText(node.object);
    return object === null ? null : `${object}.${node.property.name}`;
  }
  return null;
};

export const isIdentifier = (
  node: Node | null | undefined,
): node is ESTree.IdentifierReference => node?.type === "Identifier";

export const isFunction = (node: Node): node is FunctionNode =>
  node.type === "ArrowFunctionExpression" ||
  node.type === "FunctionExpression" ||
  node.type === "FunctionDeclaration";

/** Returns the closest function that contains node */
export const enclosingFunction = (node: Node): FunctionNode | undefined =>
  ancestors(node).find(isFunction);
