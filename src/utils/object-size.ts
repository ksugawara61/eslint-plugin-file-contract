import type { ESTree } from "@oxlint/plugins";
import {
  descendants,
  enclosingFunction,
  type FunctionNode,
  isIdentifier,
  type Node,
} from "./ast.ts";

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

/** How properties whose value is an object written inline are counted. */
export type NestedCount = "flatten" | "one";

/** A property signature whose type is an object type literal written inline, such as `a: { b: string }`. */
const inlineTypeLiteral = (member: Node): Node | undefined => {
  if (member.type !== "TSPropertySignature") return undefined;
  const type = member.typeAnnotation?.typeAnnotation;
  return type?.type === "TSTypeLiteral" ? type : undefined;
};

/** Counts type members, each as 1, or with nested "flatten", an inline object type as its own members (at least 1). */
const membersCount = (members: Node[], nested: NestedCount): number =>
  members.reduce((sum, member) => {
    const literal =
      nested === "flatten" ? inlineTypeLiteral(member) : undefined;
    return (
      sum +
      (literal?.type === "TSTypeLiteral"
        ? Math.max(1, membersCount(literal.members, nested))
        : 1)
    );
  }, 0);

/**
 * Counts the properties of an object type, following aliases and interfaces declared in the same file.
 * An intersection adds up its parts, and a union counts as its largest member.
 * Types it cannot see, such as imported ones, count as 0.
 * With nested "flatten", a property whose type is an object type literal written inline counts as its properties.
 */
export const typePropertyCount = (
  type: Node,
  locals: LocalTypes,
  visited: ReadonlySet<string> = new Set(),
  nested: NestedCount = "one",
): number => {
  const count = (part: Node) =>
    typePropertyCount(part, locals, visited, nested);
  switch (type.type) {
    case "TSTypeLiteral":
      return membersCount(type.members, nested);
    case "TSInterfaceBody":
      return membersCount(type.body, nested);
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
      return typePropertyCount(
        local,
        locals,
        new Set([...visited, name]),
        nested,
      );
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

const patternPropertyCount = (pattern: Node): number =>
  pattern.type === "ObjectPattern"
    ? pattern.properties.filter((property) => property.type !== "RestElement")
        .length
    : 0;

const annotationOf = (pattern: Node): Node | undefined =>
  pattern.type === "Identifier" || pattern.type === "ObjectPattern"
    ? (pattern.typeAnnotation?.typeAnnotation ?? undefined)
    : undefined;

/** `Props` in `const Menu: FC<Props> = (props) => ...`, which types the first parameter. */
const variableTypeArgument = (node: FunctionNode): Node | undefined => {
  const { parent } = node;
  if (parent.type !== "VariableDeclarator" || parent.id.type !== "Identifier") {
    return undefined;
  }
  const type = parent.id.typeAnnotation?.typeAnnotation;
  return type?.type === "TSTypeReference"
    ? type.typeArguments?.params[0]
    : undefined;
};

export type PropertyCount = { count: number; node: Node };

/**
 * Counts the properties of each parameter of a function.
 * A parameter counts as the larger of its destructured keys (without the rest element)
 * and the properties of its type, when the type is written inline or declared in the same file.
 */
export const paramPropertyCounts = (
  fn: FunctionNode,
  locals: LocalTypes,
): PropertyCount[] =>
  fn.params.map((param, index) => {
    const pattern =
      param.type === "AssignmentPattern" ? param.left : (param as Node);
    const type =
      annotationOf(pattern) ??
      (index === 0 ? variableTypeArgument(fn) : undefined);
    return {
      count: Math.max(
        patternPropertyCount(pattern),
        type ? typePropertyCount(type, locals) : 0,
      ),
      node: param as Node,
    };
  });

/**
 * Counts the properties of an object literal, a spread as 1.
 * A property whose value is an object literal counts as the properties of that object (at least 1),
 * so grouping values into nested objects does not lower the count.
 */
export const objectLiteralSize = (object: ESTree.ObjectExpression): number =>
  object.properties.reduce((sum, property) => {
    if (property.type !== "Property" || property.method) return sum + 1;
    const value = unwrapExpression(property.value);
    return (
      sum +
      (value.type === "ObjectExpression"
        ? Math.max(1, objectLiteralSize(value))
        : 1)
    );
  }, 0);

/**
 * Counts the properties of the return type and of an object literal in an arrow function's expression body.
 * Objects written inline in them count as their properties.
 */
export const ownReturnPropertyCounts = (
  fn: FunctionNode,
  locals: LocalTypes,
): PropertyCount[] => {
  const returnType = fn.returnType?.typeAnnotation;
  const counts: PropertyCount[] = returnType
    ? [
        {
          count: typePropertyCount(returnType, locals, new Set(), "flatten"),
          node: returnType,
        },
      ]
    : [];
  if (fn.type === "ArrowFunctionExpression" && fn.expression) {
    counts.push(...returnedObjectCount(fn.body as Node));
  }
  return counts;
};

/** Counts the properties of a returned object literal, a spread as 1 and a nested object literal as its properties. */
export const returnedObjectCount = (value: Node | null): PropertyCount[] => {
  if (!value) return [];
  const object = unwrapExpression(value);
  return object.type === "ObjectExpression"
    ? [{ count: objectLiteralSize(object), node: object }]
    : [];
};
/**
 * Counts the properties of everything a function returns: its return type,
 * and each object literal it returns, not counting functions nested in it.
 */
export const returnPropertyCounts = (
  fn: FunctionNode,
  locals: LocalTypes,
): PropertyCount[] => [
  ...ownReturnPropertyCounts(fn, locals),
  ...(fn.body?.type === "BlockStatement"
    ? descendants(fn.body).flatMap((node) =>
        node.type === "ReturnStatement" && enclosingFunction(node) === fn
          ? returnedObjectCount(node.argument)
          : [],
      )
    : []),
];
