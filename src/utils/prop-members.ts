import { dirname, relative } from "node:path";
import type * as TS from "typescript";
import {
  isAllowedPropValue,
  isSlotType,
  type PropValueOptions,
} from "./prop-values.ts";
import type { Ts } from "./ts-module.ts";
import { matchesTypePattern, normalizeTypeText } from "./type-pattern.ts";
import {
  type Analysis,
  createAnalysis,
  deeper,
  MAX_DEPTH,
  type ResolvedType,
  resolveTypeName,
} from "./type-resolution.ts";

type SignatureMember = {
  file: TS.SourceFile;
  isFunction: boolean;
  kind: "signature";
  name: string;
  node: TS.MethodSignature | TS.PropertySignature;
};

/** The `children` that `PropsWithChildren` adds, located at the `PropsWithChildren` reference. */
type ChildrenMember = {
  file: TS.SourceFile;
  kind: "children";
  name: "children";
  node: TS.TypeReferenceNode;
};

/** A props type, or a part of it, whose members cannot be listed. */
type UnresolvedMember = {
  file: TS.SourceFile;
  kind: "unresolved";
  node: TS.Node;
};

type Member = ChildrenMember | SignatureMember | UnresolvedMember;

export type PropertyOwner = {
  kind: "component" | "type";
  name: string;
};

export type UnresolvedPropsType = {
  declaredIn?: string;
  range?: readonly [number, number];
  text: string;
};

export type PropMembers = {
  props: PropMember[];
  unresolved: UnresolvedPropsType[];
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

const unresolved = (node: TS.Node, file: TS.SourceFile): Member[] => [
  { file, kind: "unresolved", node },
];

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
    return [{ file, isFunction, kind: "signature", name, node: element }];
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
  reference: Reference,
): Member[] => {
  if (keys === null) {
    return generic === "Pick"
      ? unresolved(reference.node, reference.file)
      : members;
  }
  return members.filter(
    (member) =>
      member.kind === "unresolved" ||
      keys.includes(member.name) === (generic === "Pick"),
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
    clause.types.flatMap((type) => {
      const name = nameOfExpression(ts, type.expression);
      return name === null
        ? unresolved(type, file)
        : membersOfName(
            name,
            type.typeArguments,
            { file, node: type },
            analysis,
          );
    }),
  );
  return [
    ...membersOfElements(declaration.members, file, analysis),
    ...inherited,
  ];
};

/** Where a type name is referenced, to locate what it adds or what cannot be resolved. */
type Reference = {
  file: TS.SourceFile;
  node: TS.ExpressionWithTypeArguments | TS.TypeReferenceNode;
};

/** The dotted name of `React.Component` in `extends`, or null for any other expression. */
const nameOfExpression = (ts: Ts, expression: TS.Expression): string | null => {
  if (ts.isIdentifier(expression)) return expression.text;
  if (!ts.isPropertyAccessExpression(expression)) return null;
  const left = nameOfExpression(ts, expression.expression);
  return left === null ? null : `${left}.${expression.name.text}`;
};

const nameOfEntity = (ts: Ts, name: TS.EntityName): string =>
  ts.isIdentifier(name)
    ? name.text
    : `${nameOfEntity(ts, name.left)}.${name.right.text}`;

/** `PropsWithChildren<T>` is checked as `T` with a `children` slot, unless `T` declares `children` itself. */
const membersWithChildren = (
  target: TS.TypeNode | undefined,
  reference: Reference,
  analysis: Analysis,
): Member[] => {
  const members = membersOfType(target, reference.file, analysis);
  const hasChildren = members.some(
    (member) => member.kind !== "unresolved" && member.name === "children",
  );
  if (hasChildren || !analysis.ts.isTypeReferenceNode(reference.node)) {
    return members;
  }
  return [
    ...members,
    {
      file: reference.file,
      kind: "children",
      name: "children",
      node: reference.node,
    },
  ];
};

const membersOfName = (
  name: string,
  typeArguments: readonly TS.TypeNode[] | undefined,
  reference: Reference,
  analysis: Analysis,
): Member[] => {
  const { ts } = analysis;
  const { file } = reference;
  const [target, keys] = typeArguments ?? [];
  const baseName = name.replace(/^React\./, "");
  if (TRANSPARENT_GENERICS.has(name)) {
    return membersOfType(target, file, analysis);
  }
  if (baseName === "PropsWithChildren") {
    return membersWithChildren(target, reference, analysis);
  }
  if (name === "Pick" || name === "Omit") {
    return pickedMembers(
      name,
      membersOfType(target, file, analysis),
      literalKeys(ts, keys),
      reference,
    );
  }
  const resolved = name.includes(".")
    ? undefined
    : resolveTypeName(name, file, analysis);
  return resolved
    ? membersOfDeclaration(resolved, deeper(analysis))
    : unresolved(reference.node, file);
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
  if (ts.isTypeReferenceNode(node)) {
    return membersOfName(
      nameOfEntity(ts, node.typeName),
      node.typeArguments,
      { file, node },
      analysis,
    );
  }
  return unresolved(node, file);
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
  { file, node }: Member,
  root: TS.SourceFile,
): Pick<PropMember, "declaredIn" | "range"> =>
  file === root
    ? { range: [node.getStart(file), node.getEnd()] }
    : { declaredIn: relative(dirname(root.fileName), file.fileName) };

/** The type of `children` that `PropsWithChildren` adds. */
const CHILDREN_TYPE = "ReactNode";

const toPropMember = (
  member: ChildrenMember | SignatureMember,
  analysis: Analysis,
): PropMember => {
  const location = { ...locationOf(member, analysis.root), name: member.name };
  if (member.kind === "children") {
    return {
      ...location,
      isAllowedValue: ({ types }) => matchesTypePattern(types, CHILDREN_TYPE),
      isFunction: false,
      isSlotType: true,
    };
  }
  return {
    ...location,
    isAllowedValue: (options) =>
      isAllowedPropValue(member.node, member.file, analysis, options),
    isFunction: member.isFunction,
    isSlotType:
      analysis.ts.isPropertySignature(member.node) &&
      isSlotType(member.node.type, member.file, analysis.ts),
  };
};

const toUnresolved = (
  member: UnresolvedMember,
  root: TS.SourceFile,
): UnresolvedPropsType => ({
  ...locationOf(member, root),
  text: normalizeTypeText(member.node.getText(member.file)),
});

const isProp = (member: Member): member is ChildrenMember | SignatureMember =>
  member.kind !== "unresolved";

const membersOfOwnType = (
  name: string,
  root: TS.SourceFile,
  analysis: Analysis,
): Member[] => {
  const resolved = resolveTypeName(name, root, analysis);
  return resolved ? membersOfDeclaration(resolved, deeper(analysis)) : [];
};

/**
 * Lists the props of a component, or the properties of a type, declared in filename.
 * A component's props type comes from the first type argument of the variable's annotation (such as `FC<Props>`) or the annotation of the function's first parameter.
 * It follows type literals, intersections, same-file type aliases and interfaces, and resolves imported types with tsconfig.
 * `Partial` / `Readonly` / `Required` are checked by their contents, and `Pick` / `Omit` narrow the keys.
 * `PropsWithChildren<T>` is checked as `T` with a `children` slot of type `ReactNode`.
 * Functions are function types, method signatures, unions with them, function type aliases and interfaces with call signatures.
 * Types in node_modules and declaration files are not followed: they are listed in `unresolved`, with any other part of the type whose members cannot be listed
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
  return ({ kind, name }: PropertyOwner): PropMembers => {
    const analysis = analysisOf();
    const { root, ts } = analysis;
    const propsType =
      kind === "component" ? propsTypeOf(ts, root, name) : undefined;
    const members =
      kind === "component"
        ? propsType
          ? membersOfType(propsType, root, analysis)
          : []
        : membersOfOwnType(name, root, analysis);
    const unique = members.filter(
      (member, index) =>
        members.findIndex(({ node }) => node === member.node) === index,
    );
    return {
      props: unique
        .filter(isProp)
        .map((member) => toPropMember(member, analysis)),
      unresolved: unique
        .filter((member) => !isProp(member))
        .map((member) => toUnresolved(member, root)),
    };
  };
};
