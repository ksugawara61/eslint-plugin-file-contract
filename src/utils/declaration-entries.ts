import type { ESTree } from "@oxlint/plugins";
import type { DeclarationKind } from "../messages.ts";
import { childNodes, type Node } from "./ast.ts";
import { globToRegExp } from "./glob.ts";
import { matchesTypePattern } from "./type-pattern.ts";

/** A `declarations` entry that allows a kind of declaration only when it meets every condition. */
export type DeclarationEntry = {
  /** Type patterns for the variable's annotation, as in `exports`. */
  annotation?: string[];
  kind: DeclarationKind;
  /** A glob for the declared name, as in `exports`. */
  name?: string;
  /** Names of the JSX elements, such as `Suspense`, as whose child the function must be rendered, and only rendered, in the file. */
  renderedIn?: string[];
};

/** A kind string, which allows every declaration of the kind, or an entry with conditions. */
export type DeclarationOption = DeclarationEntry | DeclarationKind;

export type DeclarationTarget = {
  declarator?: ESTree.VariableDeclarator;
  kind: DeclarationKind;
  name: string;
};

/** A use of a name in the file: rendered as `<Name>` inside the children of the listed elements, or any other reference. */
type Usage = { containers: string[]; rendered: boolean };

export type RenderUsages = ReadonlyMap<string, Usage[]>;

export const toDeclarationEntry = (
  option: DeclarationOption,
): DeclarationEntry => (typeof option === "string" ? { kind: option } : option);

const jsxNameText = (name: Node): string | null => {
  switch (name.type) {
    case "JSXIdentifier":
      return name.name;
    case "JSXMemberExpression": {
      const object = jsxNameText(name.object);
      return object === null ? null : `${object}.${name.property.name}`;
    }
    default:
      return null;
  }
};

/** Nodes whose identifiers are types, names of properties, or the names being declared, not references to a value. */
const isTypeNode = (node: Node) =>
  node.type.startsWith("TS") &&
  node.type !== "TSAsExpression" &&
  node.type !== "TSSatisfiesExpression" &&
  node.type !== "TSNonNullExpression" &&
  node.type !== "TSInstantiationExpression";

/** The children of node that can hold references, leaving out names that are not references. */
const referenceChildren = (node: Node): Node[] => {
  switch (node.type) {
    case "VariableDeclarator":
      return node.init ? [node.init] : [];
    case "FunctionDeclaration":
    case "FunctionExpression":
      return [...node.params, ...(node.body ? [node.body] : [])];
    case "MemberExpression":
      return node.computed ? [node.object, node.property] : [node.object];
    case "Property":
      return node.computed || node.shorthand
        ? [node.key, node.value]
        : [node.value];
    case "ImportDeclaration":
    case "JSXClosingElement":
      return [];
    default:
      return childNodes(node).filter((child) => !isTypeNode(child));
  }
};

/**
 * Collects, for each name in the file, where it is used:
 * as a JSX element `<Name>`, with the names of the elements whose children it is inside, or as any other reference.
 * A component passed in an attribute, such as `fallback`, is not inside the children of that element.
 */
export const collectRenderUsages = (program: ESTree.Program): RenderUsages => {
  const usages = new Map<string, Usage[]>();
  const add = (name: string, usage: Usage) => {
    usages.set(name, [...(usages.get(name) ?? []), usage]);
  };
  const visit = (node: Node, containers: string[]) => {
    if (node.type === "JSXElement") {
      const name = jsxNameText(node.openingElement.name);
      const opening = node.openingElement.name;
      if (opening.type === "JSXIdentifier") {
        add(opening.name, { containers, rendered: true });
      } else {
        visit(opening, containers);
      }
      for (const attribute of node.openingElement.attributes) {
        visit(attribute, containers);
      }
      const inner = name === null ? containers : [...containers, name];
      for (const child of node.children) visit(child, inner);
      return;
    }
    if (node.type === "JSXMemberExpression") {
      visit(node.object, containers);
      return;
    }
    if (node.type === "Identifier" || node.type === "JSXIdentifier") {
      add(node.name, { containers, rendered: false });
      return;
    }
    if (node.type === "JSXAttribute") {
      if (node.value) visit(node.value, containers);
      return;
    }
    for (const child of referenceChildren(node)) visit(child, containers);
  };
  visit(program, []);
  return usages;
};

const isRenderedOnlyIn = (usages: Usage[] | undefined, patterns: RegExp[]) =>
  usages !== undefined &&
  usages.length > 0 &&
  usages.every(
    ({ containers, rendered }) =>
      rendered &&
      containers.some((container) =>
        patterns.some((pattern) => pattern.test(container)),
      ),
  );

const annotationText = (
  { declarator }: DeclarationTarget,
  textOf: (node: Node) => string,
) => {
  const annotation =
    declarator?.id.type === "Identifier"
      ? declarator.id.typeAnnotation?.typeAnnotation
      : undefined;
  return annotation ? textOf(annotation) : undefined;
};

/**
 * Builds a test of whether a top-level declaration matches any of the `declarations` options.
 * `usagesOf` is called only when an entry has `renderedIn`.
 */
export const createDeclarationMatcher = (options: DeclarationOption[]) => {
  const entries = options.map(toDeclarationEntry).map((entry) => ({
    entry,
    name: entry.name === undefined ? null : globToRegExp(entry.name),
    renderedIn: entry.renderedIn?.map(globToRegExp) ?? null,
  }));
  return (
    target: DeclarationTarget,
    {
      textOf,
      usagesOf,
    }: { textOf: (node: Node) => string; usagesOf: () => RenderUsages },
  ) =>
    entries.some(
      ({ entry, name, renderedIn }) =>
        entry.kind === target.kind &&
        (name === null || name.test(target.name)) &&
        (entry.annotation === undefined ||
          matchesTypePattern(
            entry.annotation,
            annotationText(target, textOf),
          )) &&
        (renderedIn === null ||
          isRenderedOnlyIn(usagesOf().get(target.name), renderedIn)),
    );
};
