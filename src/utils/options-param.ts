import type { ESTree } from "@oxlint/plugins";
import type { Node } from "./ast.ts";
import { annotationOf, type TypeScope } from "./type-origin.ts";

export type OptionsParamViolation =
  | { kind: "count"; node: Node }
  | { key: string; kind: "property"; node: Node }
  | { kind: "shape"; node: Node };

const OPTION_VALUE_KEYWORDS = new Set([
  "TSBooleanKeyword",
  "TSLiteralType",
  "TSNullKeyword",
  "TSNumberKeyword",
  "TSStringKeyword",
  "TSUndefinedKeyword",
]);

const isOptionValueType = (
  node: Node | null | undefined,
  scope: TypeScope,
  visited: ReadonlySet<string>,
): boolean => {
  if (!node) return false;
  if (OPTION_VALUE_KEYWORDS.has(node.type)) return true;
  if (node.type === "TSUnionType") {
    return node.types.every((member) =>
      isOptionValueType(member, scope, visited),
    );
  }
  if (node.type !== "TSTypeReference" || node.typeName.type !== "Identifier") {
    return false;
  }
  const { name } = node.typeName;
  const alias = scope.aliases.get(name);
  if (alias === undefined || visited.has(name)) return false;
  return isOptionValueType(alias, scope, new Set([...visited, name]));
};

const typeLiteralOf = (
  node: Node | null | undefined,
  scope: TypeScope,
  visited: ReadonlySet<string>,
): ESTree.TSTypeLiteral | null => {
  if (!node) return null;
  if (node.type === "TSTypeLiteral") return node;
  if (node.type !== "TSTypeReference" || node.typeName.type !== "Identifier") {
    return null;
  }
  const { name } = node.typeName;
  const alias = scope.aliases.get(name);
  if (alias === undefined || visited.has(name)) return null;
  return typeLiteralOf(alias, scope, new Set([...visited, name]));
};

type OptionsProperty = { key: string; member: Node; type: Node | undefined };

const propertyOf = (member: Node): OptionsProperty[] => {
  if (member.type !== "TSPropertySignature" || member.computed) return [];
  const type = member.typeAnnotation?.typeAnnotation;
  if (member.key.type === "Identifier") {
    return [{ key: member.key.name, member, type }];
  }
  return member.key.type === "Literal"
    ? [{ key: String(member.key.value), member, type }]
    : [];
};

/**
 * Checks the type of a parameter accepted as options.
 * It must be an object type with only properties (a type literal or a same-file type alias),
 * with at most maxProperties properties, each typed as string / number / boolean,
 * a literal, null / undefined, or a union of these (same-file type aliases included).
 */
export const optionsParamViolations = (
  param: Node,
  scope: TypeScope,
  maxProperties: number,
): OptionsParamViolation[] => {
  const literal = typeLiteralOf(annotationOf(param), scope, new Set());
  if (literal === null) return [{ kind: "shape", node: param }];
  const properties = literal.members.flatMap(propertyOf);
  if (properties.length !== literal.members.length) {
    return [{ kind: "shape", node: param }];
  }
  const propertyViolations = properties.flatMap(
    ({ key, member, type }): OptionsParamViolation[] =>
      isOptionValueType(type, scope, new Set())
        ? []
        : [{ key, kind: "property", node: member }],
  );
  return properties.length > maxProperties
    ? [{ kind: "count", node: param }, ...propertyViolations]
    : propertyViolations;
};
