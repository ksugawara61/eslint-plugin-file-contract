import type { ESTree } from "@oxlint/plugins";
import type { Messages, SignatureCheck, Subject } from "../messages.ts";
import { calleeText, type Node } from "./ast.ts";
import { annotationOf, type FunctionNode } from "./type-origin.ts";
import { matchesTypePattern } from "./type-pattern.ts";

export type SignatureEntry = {
  annotation?: string[];
  call?: string[];
  paramTypes?: string[];
  returns?: string[];
  satisfies?: string[];
};

export type SignatureTarget = Subject & {
  declarator?: ESTree.VariableDeclarator;
  fn?: FunctionNode;
  node: Node;
};

type SignatureContext = {
  messages: Messages;
  report: (node: Node, message: string) => void;
  role: string;
  textOf: (node: Node) => string;
};

type SingleCheck = {
  key: SignatureCheck;
  text: (
    target: SignatureTarget,
    textOf: SignatureContext["textOf"],
  ) => string | undefined;
};

const textOrUndefined = (
  node: Node | null | undefined,
  textOf: SignatureContext["textOf"],
) => (node ? textOf(node) : undefined);

const SINGLE_CHECKS: SingleCheck[] = [
  {
    key: "annotation",
    text: ({ declarator }, textOf) =>
      declarator?.id.type === "Identifier"
        ? textOrUndefined(declarator.id.typeAnnotation?.typeAnnotation, textOf)
        : undefined,
  },
  {
    key: "satisfies",
    text: ({ declarator }, textOf) =>
      declarator?.init?.type === "TSSatisfiesExpression"
        ? textOf(declarator.init.typeAnnotation)
        : undefined,
  },
  {
    key: "call",
    text: ({ declarator }) =>
      declarator?.init?.type === "CallExpression"
        ? (calleeText(declarator.init.callee) ?? undefined)
        : undefined,
  },
  {
    key: "returns",
    text: ({ fn }, textOf) =>
      textOrUndefined(fn?.returnType?.typeAnnotation, textOf),
  },
];

const patternsOf = (
  entries: SignatureEntry[],
  key: keyof SignatureEntry,
): string[] | null =>
  entries.some((entry) => entry[key] === undefined)
    ? null
    : entries.flatMap((entry) => entry[key] ?? []);

const checkParamTypes = (
  target: SignatureTarget,
  patterns: string[],
  { messages, report, role, textOf }: SignatureContext,
) => {
  for (const [index, param] of (target.fn?.params ?? []).entries()) {
    const text = textOrUndefined(annotationOf(param), textOf);
    if (matchesTypePattern(patterns, text)) continue;
    report(
      param,
      messages.paramTypeAnnotation(role, target, index + 1, patterns),
    );
  }
};

/**
 * Restricts the type annotation, `satisfies` type, initializer call, and return and parameter annotations of an export by type patterns.
 * When several entries match, an aspect that any of them leaves open is not checked.
 */
export const checkSignature = (
  target: SignatureTarget,
  entries: SignatureEntry[],
  context: SignatureContext,
) => {
  for (const { key, text } of SINGLE_CHECKS) {
    const patterns = patternsOf(entries, key);
    if (patterns === null) continue;
    if (matchesTypePattern(patterns, text(target, context.textOf))) continue;
    context.report(
      target.node,
      context.messages.signature(context.role, target, key, patterns),
    );
  }
  const paramPatterns = patternsOf(entries, "paramTypes");
  if (paramPatterns !== null) checkParamTypes(target, paramPatterns, context);
};
