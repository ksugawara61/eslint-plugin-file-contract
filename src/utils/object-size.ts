import type { ESTree } from "@oxlint/plugins";
import { type FunctionNode, isIdentifier, type Node } from "./ast.ts";

/** Type aliases and interfaces declared at the top level of a file, by name. */
export type LocalTypes = Map<string, Node>;

/** Wrappers whose type argument has the same properties as the type itself. */
const TRANSPARENT_WRAPPERS = new Set([
  "Partial",
  "Promise",
  "Readonly",
  "Required",
]);

const declarationOf = (statement: Node): Node | null | undefined =>
  statement.type === "ExportNamedDeclaration" ||
  statement.type === "ExportDefaultDeclaration"
    ? statement.declaration
    : statement;

export const collectLocalTypes = (program: ESTree.Program): LocalTypes =>
  new Map(
    program.body.flatMap((statement): [string, Node][] => {
      const declaration = declarationOf(statement);
      if (declaration?.type === "TSTypeAliasDeclaration") {
        return [[declaration.id.name, declaration.typeAnnotation]];
      }
      if (declaration?.type === "TSInterfaceDeclaration") {
        return [[declaration.id.name, declaration.body]];
      }
      return [];
    }),
  );

/**
 * Counts the properties of an object type, following aliases and interfaces declared in the same file.
 * An intersection adds up its parts, and a union counts as its largest member.
 * Types it cannot see, such as imported ones, count as 0.
 */
export const typePropertyCount = (
  type: Node,
  locals: LocalTypes,
  visited: ReadonlySet<string> = new Set(),
): number => {
  const count = (part: Node) => typePropertyCount(part, locals, visited);
  switch (type.type) {
    case "TSTypeLiteral":
      return type.members.length;
    case "TSInterfaceBody":
      return type.body.length;
    case "TSIntersectionType":
      return type.types.reduce((sum, part) => sum + count(part), 0);
    case "TSUnionType":
      return Math.max(0, ...type.types.map(count));
    case "TSTypeReference": {
      if (!isIdentifier(type.typeName)) return 0;
      const { name } = type.typeName;
      const [argument] = type.typeArguments?.params ?? [];
      if (TRANSPARENT_WRAPPERS.has(name) && argument) return count(argument);
      const local = locals.get(name);
      if (!local || visited.has(name)) return 0;
      return typePropertyCount(local, locals, new Set([...visited, name]));
    }
    default:
      return 0;
  }
};

/** `x as T`, `x satisfies T` and `x!` are the same object as `x`. */
export const unwrapExpression = (node: Node): Node =>
  node.type === "TSAsExpression" ||
  node.type === "TSSatisfiesExpression" ||
  node.type === "TSNonNullExpression"
    ? unwrapExpression(node.expression)
    : node;

const propertyKeyName = (key: Node): string | undefined => {
  if (key.type === "Identifier") return key.name;
  if (key.type === "Literal" && typeof key.value === "string") return key.value;
  return undefined;
};

/** The name a function is known by, such as `useMenu` in `const useMenu = () => {}`. */
export const functionName = (node: FunctionNode): string | undefined => {
  if (node.id) return node.id.name;
  const { parent } = node;
  switch (parent.type) {
    case "VariableDeclarator":
      return isIdentifier(parent.id) ? parent.id.name : undefined;
    case "MethodDefinition":
    case "Property":
    case "PropertyDefinition":
      return parent.computed ? undefined : propertyKeyName(parent.key);
    case "AssignmentExpression":
      return isIdentifier(parent.left) ? parent.left.name : undefined;
    default:
      return undefined;
  }
};
