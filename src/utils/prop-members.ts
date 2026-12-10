import { dirname, relative } from "node:path";
import type * as TS from "typescript";
import {
  isAllowedPropValue,
  isSlotType,
  type PropValueOptions,
} from "./prop-values.ts";
import type { Ts } from "./ts-module.ts";
import {
  type Analysis,
  createAnalysis,
  deeper,
  MAX_DEPTH,
  type ResolvedType,
  resolveTypeName,
} from "./type-resolution.ts";

type Member = {
  file: TS.SourceFile;
  isFunction: boolean;
  name: string;
  node: TS.MethodSignature | TS.PropertySignature;
};

export type PropertyOwner = {
  kind: "component" | "type";
  name: string;
};

export type PropMember = {
  declaredIn?: string;
  isAllowedValue: (options: PropValueOptions) => boolean;
  isFunction: boolean;
  isSlotType: boolean;
  range?: readonly [number, number];
  name: string;
};

const TRANSPARENT_GENERICS = new Set(["Partial", "Readonly", "Required"]);

const isFunctionType = (
  node: TS.TypeNode | undefined,
  file: TS.SourceFile,
  analysis: Analysis,
): boolean => {
  const { ts } = analysis;
  if (!node || analysis.depth > MAX_DEPTH) return false;
  if (ts.isFunctionTypeNode(node)) return true;
  if (ts.isParenthesizedTypeNode(node)) {
    return isFunctionType(node.type, file, analysis);
  }
  if (ts.isUnionTypeNode(node)) {
    return node.types.some((member) => isFunctionType(member, file, analysis));
  }
  if (!ts.isTypeReferenceNode(node) || !ts.isIdentifier(node.typeName)) {
    return false;
  }
  const resolved = resolveTypeName(node.typeName.text, file, analysis);
  if (!resolved) return false;
  const { declaration } = resolved;
  return ts.isTypeAliasDeclaration(declaration)
    ? isFunctionType(declaration.type, resolved.file, deeper(analysis))
    : declaration.members.some(ts.isCallSignatureDeclaration);
};

const memberName = (ts: Ts, name: TS.PropertyName) =>
  ts.isIdentifier(name) || ts.isStringLiteral(name) ? name.text : null;

const membersOfElements = (
  elements: readonly TS.TypeElement[],
  file: TS.SourceFile,
  analysis: Analysis,
): Member[] => {
  const { ts } = analysis;
  return elements.flatMap((element): Member[] => {
    if (!ts.isPropertySignature(element) && !ts.isMethodSignature(element)) {
      return [];
    }
    const name = memberName(ts, element.name);
    if (name === null) return [];
    const isFunction =
      ts.isMethodSignature(element) ||
      isFunctionType(element.type, file, analysis);
    return [{ file, isFunction, name, node: element }];
  });
};

const literalKeys = (
  ts: Ts,
  node: TS.TypeNode | undefined,
): string[] | null => {
  if (!node) return null;
  if (ts.isLiteralTypeNode(node) && ts.isStringLiteral(node.literal)) {
    return [node.literal.text];
  }
  if (!ts.isUnionTypeNode(node)) return null;
  const keys = node.types.map((member) => literalKeys(ts, member));
  return keys.every((key) => key !== null) ? keys.flat() : null;
};

const pickedMembers = (
  generic: "Omit" | "Pick",
  members: Member[],
  keys: string[] | null,
) => {
  if (keys === null) return generic === "Pick" ? [] : members;
  return members.filter(
    ({ name }) => keys.includes(name) === (generic === "Pick"),
  );
};

const membersOfDeclaration = (
  { declaration, file }: ResolvedType,
  analysis: Analysis,
): Member[] => {
  const { ts } = analysis;
  if (ts.isTypeAliasDeclaration(declaration)) {
    return membersOfType(declaration.type, file, analysis);
  }
  const inherited = (declaration.heritageClauses ?? []).flatMap((clause) =>
    clause.types.flatMap((type) =>
      ts.isIdentifier(type.expression)
        ? membersOfName(
            type.expression.text,
            type.typeArguments,
            file,
            analysis,
          )
        : [],
    ),
  );
  return [
    ...membersOfElements(declaration.members, file, analysis),
    ...inherited,
  ];
};

const membersOfName = (
  name: string,
  typeArguments: readonly TS.TypeNode[] | undefined,
  file: TS.SourceFile,
  analysis: Analysis,
): Member[] => {
  const { ts } = analysis;
  const [target, keys] = typeArguments ?? [];
  if (TRANSPARENT_GENERICS.has(name)) {
    return membersOfType(target, file, analysis);
  }
  if (name === "Pick" || name === "Omit") {
    return pickedMembers(
      name,
      membersOfType(target, file, analysis),
      literalKeys(ts, keys),
    );
  }
  const resolved = resolveTypeName(name, file, analysis);
  return resolved ? membersOfDeclaration(resolved, deeper(analysis)) : [];
};

const membersOfType = (
  node: TS.TypeNode | undefined,
  file: TS.SourceFile,
  analysis: Analysis,
): Member[] => {
  const { ts } = analysis;
  if (!node || analysis.depth > MAX_DEPTH) return [];
  if (ts.isParenthesizedTypeNode(node)) {
    return membersOfType(node.type, file, analysis);
  }
  if (ts.isTypeLiteralNode(node)) {
    return membersOfElements(node.members, file, analysis);
  }
  if (ts.isIntersectionTypeNode(node) || ts.isUnionTypeNode(node)) {
    return node.types.flatMap((member) =>
      membersOfType(member, file, analysis),
    );
  }
  return ts.isTypeReferenceNode(node) && ts.isIdentifier(node.typeName)
    ? membersOfName(node.typeName.text, node.typeArguments, file, analysis)
    : [];
};

const unwrap = (ts: Ts, node: TS.Expression): TS.Expression =>
  ts.isParenthesizedExpression(node) ||
  ts.isAsExpression(node) ||
  ts.isSatisfiesExpression(node)
    ? unwrap(ts, node.expression)
    : node;

const firstParamType = (
  ts: Ts,
  node: TS.Expression | undefined,
): TS.TypeNode | undefined => {
  if (!node) return undefined;
  const fn = unwrap(ts, node);
  return ts.isArrowFunction(fn) || ts.isFunctionExpression(fn)
    ? fn.parameters[0]?.type
    : undefined;
};

const propsTypeOfVariable = (ts: Ts, declaration: TS.VariableDeclaration) => {
  const { type } = declaration;
  if (type && ts.isTypeReferenceNode(type) && type.typeArguments?.[0]) {
    return type.typeArguments[0];
  }
  return firstParamType(ts, declaration.initializer);
};

const propsTypeOf = (ts: Ts, file: TS.SourceFile, name: string) => {
  for (const statement of file.statements) {
    if (ts.isFunctionDeclaration(statement) && statement.name?.text === name) {
      return statement.parameters[0]?.type;
    }
    if (!ts.isVariableStatement(statement)) continue;
    const declaration = statement.declarationList.declarations.find(
      (item) => ts.isIdentifier(item.name) && item.name.text === name,
    );
    if (declaration) return propsTypeOfVariable(ts, declaration);
  }
  return undefined;
};

const locationOf = (
  { file, name, node }: Member,
  root: TS.SourceFile,
): Pick<PropMember, "declaredIn" | "name" | "range"> =>
  file === root
    ? { name, range: [node.getStart(file), node.getEnd()] }
    : {
        declaredIn: relative(dirname(root.fileName), file.fileName),
        name,
      };

const toPropMember = (member: Member, analysis: Analysis): PropMember => ({
  ...locationOf(member, analysis.root),
  isAllowedValue: (options) =>
    isAllowedPropValue(member.node, member.file, analysis, options),
  isFunction: member.isFunction,
  isSlotType:
    analysis.ts.isPropertySignature(member.node) &&
    isSlotType(member.node.type, member.file, analysis.ts),
});

/**
 * Lists the props of a component, or the properties of a type, declared in filename.
 * A component's props type comes from the first type argument of the variable's annotation (such as `FC<Props>`) or the annotation of the function's first parameter.
 * It follows type literals, intersections, same-file type aliases and interfaces, and resolves imported types with tsconfig.
 * `Partial` / `Readonly` / `Required` are checked by their contents, and `Pick` / `Omit` narrow the keys.
 * Functions are function types, method signatures, unions with them, function type aliases and interfaces with call signatures.
 * Types in node_modules and declaration files are not followed
 */
export const createPropMembersResolver = (
  filename: string,
  sourceText: string,
) => {
  const analysisHolder: { analysis?: Analysis } = {};
  const analysisOf = () => {
    analysisHolder.analysis ??= createAnalysis(filename, sourceText);
    return analysisHolder.analysis;
  };
  return ({ kind, name }: PropertyOwner): PropMember[] => {
    const analysis = analysisOf();
    const { root, ts } = analysis;
    const members =
      kind === "component"
        ? membersOfType(propsTypeOf(ts, root, name), root, analysis)
        : membersOfName(name, undefined, root, analysis);
    return members
      .filter(
        (member, index) =>
          members.findIndex(({ node }) => node === member.node) === index,
      )
      .map((member) => toPropMember(member, analysis));
  };
};
