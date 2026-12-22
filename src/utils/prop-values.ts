import type * as TS from "typescript";
import { importTargetIn } from "./ts-module.ts";
import type { ImportedType } from "./type-origin.ts";
import { matchesTypePattern } from "./type-pattern.ts";
import {
  type Analysis,
  deeper,
  MAX_DEPTH,
  resolveTypeName,
} from "./type-resolution.ts";

export type PropValueOptions = {
  arrays: boolean;
  /** Tells whether a type imported in the checked file counts as a primitive, or null when no import does. */
  importedTypes: ((imported: ImportedType) => boolean) | null;
  types: string[];
};

type Allowance = PropValueOptions & { functions: boolean };

const ARRAY_GENERICS = new Set(["Array", "ReadonlyArray"]);

const SLOT_TYPES = new Set([
  "JSX.Element",
  "React.ReactElement",
  "React.ReactNode",
  "ReactElement",
  "ReactNode",
]);

const DERIVING_GENERICS = new Set([
  "NonNullable",
  "Omit",
  "Partial",
  "Pick",
  "Readonly",
  "Required",
]);

const elementAllowance = ({ importedTypes, types }: Allowance): Allowance => ({
  arrays: false,
  functions: false,
  importedTypes,
  types,
});

const isPrimitiveKeyword = (ts: Analysis["ts"], node: TS.TypeNode) =>
  node.kind === ts.SyntaxKind.StringKeyword ||
  node.kind === ts.SyntaxKind.NumberKeyword ||
  node.kind === ts.SyntaxKind.BooleanKeyword ||
  node.kind === ts.SyntaxKind.UndefinedKeyword ||
  ts.isLiteralTypeNode(node) ||
  ts.isTemplateLiteralTypeNode(node);

/**
 * Tells whether a type written in the checked file is derived from a type the file imports and allows accepts.
 * Indexed access, intersections and built-in type functions such as Pick are checked by their contents.
 * Types written in other files never match, so the result does not depend on their relative paths.
 */
const isAllowedImport = (
  node: TS.TypeNode | undefined,
  file: TS.SourceFile,
  analysis: Analysis,
  allows: (imported: ImportedType) => boolean,
): boolean => {
  const { ts } = analysis;
  if (!node || file !== analysis.root) return false;
  if (ts.isParenthesizedTypeNode(node)) {
    return isAllowedImport(node.type, file, analysis, allows);
  }
  if (ts.isIndexedAccessTypeNode(node)) {
    return isAllowedImport(node.objectType, file, analysis, allows);
  }
  if (ts.isIntersectionTypeNode(node)) {
    return node.types.every((member) =>
      isAllowedImport(member, file, analysis, allows),
    );
  }
  if (!ts.isTypeReferenceNode(node) || !ts.isIdentifier(node.typeName)) {
    return false;
  }
  const name = node.typeName.text;
  if (DERIVING_GENERICS.has(name)) {
    return isAllowedImport(node.typeArguments?.[0], file, analysis, allows);
  }
  const target = importTargetIn(ts, file, name);
  return (
    target !== undefined &&
    allows({ name: target.importedName, source: target.source })
  );
};

const areAllowedParameters = (
  parameters: readonly TS.ParameterDeclaration[],
  file: TS.SourceFile,
  analysis: Analysis,
  allowance: Allowance,
) =>
  parameters.every((parameter) =>
    isAllowedType(parameter.type, file, analysis, {
      ...allowance,
      functions: false,
    }),
  );

const isAllowedReference = (
  node: TS.TypeReferenceNode,
  file: TS.SourceFile,
  analysis: Analysis,
  allowance: Allowance,
): boolean => {
  const { ts } = analysis;
  if (!ts.isIdentifier(node.typeName)) return false;
  const name = node.typeName.text;
  if (ARRAY_GENERICS.has(name)) {
    return (
      allowance.arrays &&
      isAllowedType(
        node.typeArguments?.[0],
        file,
        analysis,
        elementAllowance(allowance),
      )
    );
  }
  const resolved = resolveTypeName(name, file, analysis);
  if (!resolved || !ts.isTypeAliasDeclaration(resolved.declaration)) {
    return false;
  }
  return isAllowedType(
    resolved.declaration.type,
    resolved.file,
    deeper(analysis),
    allowance,
  );
};

const isAllowedType = (
  node: TS.TypeNode | undefined,
  file: TS.SourceFile,
  analysis: Analysis,
  allowance: Allowance,
): boolean => {
  const { ts } = analysis;
  if (!node || analysis.depth > MAX_DEPTH) return false;
  if (isPrimitiveKeyword(ts, node)) return true;
  if (matchesTypePattern(allowance.types, node.getText(file))) return true;
  if (
    allowance.importedTypes &&
    isAllowedImport(node, file, analysis, allowance.importedTypes)
  ) {
    return true;
  }
  if (ts.isParenthesizedTypeNode(node) || ts.isTypeOperatorNode(node)) {
    return isAllowedType(node.type, file, analysis, allowance);
  }
  if (ts.isUnionTypeNode(node)) {
    return node.types.every((member) =>
      isAllowedType(member, file, analysis, allowance),
    );
  }
  return isAllowedComposite(node, file, analysis, allowance);
};

const isAllowedComposite = (
  node: TS.TypeNode,
  file: TS.SourceFile,
  analysis: Analysis,
  allowance: Allowance,
): boolean => {
  const { ts } = analysis;
  if (ts.isArrayTypeNode(node)) {
    return (
      allowance.arrays &&
      isAllowedType(
        node.elementType,
        file,
        analysis,
        elementAllowance(allowance),
      )
    );
  }
  if (ts.isFunctionTypeNode(node)) {
    return (
      allowance.functions &&
      areAllowedParameters(node.parameters, file, analysis, allowance)
    );
  }
  return (
    ts.isTypeReferenceNode(node) &&
    isAllowedReference(node, file, analysis, allowance)
  );
};

/**
 * Tells whether a prop's type is a primitive (string / number / boolean, a literal, a template literal,
 * null / undefined) or a union of these.
 * With options.arrays, arrays of primitives are allowed too.
 * Types matching options.types (such as `FragmentOf<typeof *>`) count as primitives,
 * and so do types derived from imports of the checked file that options.importedTypes accepts.
 * Function types and method signatures are allowed when their parameters meet the same condition (return types are ignored).
 * Same-file and imported type aliases are followed.
 */
export const isAllowedPropValue = (
  member: TS.MethodSignature | TS.PropertySignature,
  file: TS.SourceFile,
  analysis: Analysis,
  options: PropValueOptions,
) => {
  const allowance = { ...options, functions: true };
  return analysis.ts.isMethodSignature(member)
    ? areAllowedParameters(member.parameters, file, analysis, allowance)
    : isAllowedType(member.type, file, analysis, allowance);
};

/** Tells whether a type is ReactNode / ReactElement / JSX.Element (or a union of one with null / undefined) */
export const isSlotType = (
  node: TS.TypeNode | undefined,
  file: TS.SourceFile,
  ts: Analysis["ts"],
): boolean => {
  if (!node) return false;
  if (ts.isParenthesizedTypeNode(node)) return isSlotType(node.type, file, ts);
  if (ts.isUnionTypeNode(node)) {
    const members = node.types.filter(
      (member) => !isPrimitiveKeyword(ts, member),
    );
    return (
      members.length > 0 &&
      members.every((member) => isSlotType(member, file, ts))
    );
  }
  return (
    ts.isTypeReferenceNode(node) && SLOT_TYPES.has(node.typeName.getText(file))
  );
};
