import type { ESTree } from "@oxlint/plugins";
import type { Node } from "./ast.ts";

export type ImportedType = { name: string; source: string };

export type TypeScope = {
  aliases: ReadonlyMap<string, Node>;
  importedTypes: ReadonlyMap<string, ImportedType>;
};

type Resolution = {
  allows: (imported: ImportedType) => boolean;
  scope: TypeScope;
  typeParameters: ReadonlyMap<string, Node | null | undefined>;
  visited: ReadonlySet<string>;
};

const DERIVING_GENERICS = new Set([
  "Array",
  "NonNullable",
  "Omit",
  "Partial",
  "Pick",
  "Readonly",
  "ReadonlyArray",
  "Required",
]);

const importedName = (specifier: ESTree.ImportDeclarationSpecifier) => {
  if (specifier.type === "ImportDefaultSpecifier") return "default";
  if (specifier.type === "ImportNamespaceSpecifier") return "*";
  const { imported } = specifier;
  return imported.type === "Identifier"
    ? imported.name
    : String(imported.value);
};

export const collectImportedTypes = (
  program: ESTree.Program,
): ReadonlyMap<string, ImportedType> =>
  new Map(
    program.body.flatMap((statement) =>
      statement.type === "ImportDeclaration"
        ? statement.specifiers.map((specifier): [string, ImportedType] => [
            specifier.local.name,
            { name: importedName(specifier), source: statement.source.value },
          ])
        : [],
    ),
  );

const isNullish = (node: Node) =>
  node.type === "TSNullKeyword" || node.type === "TSUndefinedKeyword";

const resolveName = (
  name: string,
  resolution: Resolution,
  typeArgument: Node | undefined,
): boolean => {
  const { allows, scope, typeParameters, visited } = resolution;
  const local = typeParameters.has(name)
    ? typeParameters.get(name)
    : scope.aliases.get(name);
  if (local !== undefined) {
    if (visited.has(name)) return false;
    return isDerivedType(local, {
      ...resolution,
      visited: new Set([...visited, name]),
    });
  }
  const imported = scope.importedTypes.get(name);
  if (imported) return allows(imported);
  return DERIVING_GENERICS.has(name) && isDerivedType(typeArgument, resolution);
};

const isDerivedType = (
  node: Node | null | undefined,
  resolution: Resolution,
): boolean => {
  if (!node) return false;
  switch (node.type) {
    case "TSArrayType":
      return isDerivedType(node.elementType, resolution);
    case "TSTypeOperator":
      return isDerivedType(node.typeAnnotation, resolution);
    case "TSIndexedAccessType":
      return isDerivedType(node.objectType, resolution);
    case "TSUnionType": {
      const members = node.types.filter((member) => !isNullish(member));
      return (
        members.length > 0 &&
        members.every((member) => isDerivedType(member, resolution))
      );
    }
    case "TSIntersectionType":
      return node.types.every((member) => isDerivedType(member, resolution));
    case "TSTypeReference":
      return (
        node.typeName.type === "Identifier" &&
        resolveName(
          node.typeName.name,
          resolution,
          node.typeArguments?.params[0],
        )
      );
    default:
      return false;
  }
};

export const annotationOf = (param: Node): Node | undefined => {
  if (param.type === "AssignmentPattern") return annotationOf(param.left);
  if (
    param.type === "Identifier" ||
    param.type === "ObjectPattern" ||
    param.type === "ArrayPattern" ||
    param.type === "RestElement"
  ) {
    return param.typeAnnotation?.typeAnnotation;
  }
  return undefined;
};

export type FunctionNode = ESTree.ArrowFunctionExpression | ESTree.Function;

/**
 * Returns, with their positions, the parameters whose annotations cannot be derived from imported types that satisfy allows.
 * Same-file type aliases and type parameter constraints are followed; arrays, readonly, indexed access,
 * unions with null / undefined and built-in type functions such as Pick are checked by their contents.
 */
export const paramsNotDerivedFrom = (
  fn: FunctionNode,
  scope: TypeScope,
  allows: (imported: ImportedType) => boolean,
): { index: number; param: Node }[] => {
  const typeParameters = new Map(
    (fn.typeParameters?.params ?? []).map((parameter) => [
      parameter.name.name,
      parameter.constraint,
    ]),
  );
  const resolution = {
    allows,
    scope,
    typeParameters,
    visited: new Set<string>(),
  };
  return fn.params.flatMap((param: Node, index) =>
    isDerivedType(annotationOf(param), resolution) ? [] : [{ index, param }],
  );
};
