import type { FunctionNode, Node } from "./ast.ts";

export type ComplexityVariant = "classic" | "modified";

export type ComplexityLimit =
  | number
  | { max: number; variant?: ComplexityVariant };

export type ComplexityLimitOptions = {
  max: number;
  variant: ComplexityVariant;
};

export const COMPLEXITY_LIMIT_SCHEMA = {
  oneOf: [
    { minimum: 0, type: "integer" },
    {
      additionalProperties: false,
      properties: {
        max: { minimum: 0, type: "integer" },
        variant: { enum: ["classic", "modified"], type: "string" },
      },
      required: ["max"],
      type: "object",
    },
  ],
} as const;

export const normalizeComplexityLimit = (
  limit: ComplexityLimit,
): ComplexityLimitOptions =>
  typeof limit === "number"
    ? { max: limit, variant: "classic" }
    : { max: limit.max, variant: limit.variant ?? "classic" };

const LOGICAL_ASSIGNMENTS = new Set(["&&=", "||=", "??="]);

/** How much one node adds to the complexity of the function it is in. */
const weightOf = (node: Node, variant: ComplexityVariant): number => {
  switch (node.type) {
    case "CatchClause":
    case "ConditionalExpression":
    case "LogicalExpression":
    case "ForStatement":
    case "ForInStatement":
    case "ForOfStatement":
    case "IfStatement":
    case "WhileStatement":
    case "DoWhileStatement":
    case "AssignmentPattern":
      return 1;
    case "AssignmentExpression":
      return LOGICAL_ASSIGNMENTS.has(node.operator) ? 1 : 0;
    case "MemberExpression":
    case "CallExpression":
      return node.optional ? 1 : 0;
    case "SwitchCase":
      return variant === "classic" && node.test !== null ? 1 : 0;
    case "SwitchStatement":
      return variant === "modified" ? 1 : 0;
    default:
      return 0;
  }
};

const isNode = (value: unknown): value is Node =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as { type?: unknown }).type === "string";

/** Child nodes that belong to the same function: nested functions, static blocks and class field values count on their own. */
const ownChildren = (node: Node): Node[] =>
  Object.entries(node).flatMap(([key, value]) => {
    if (key === "parent") return [];
    if (
      key === "value" &&
      (node.type === "PropertyDefinition" || node.type === "AccessorProperty")
    ) {
      return [];
    }
    const children = Array.isArray(value) ? value : [value];
    return children.filter(
      (child): child is Node =>
        isNode(child) &&
        child.type !== "ArrowFunctionExpression" &&
        child.type !== "FunctionExpression" &&
        child.type !== "FunctionDeclaration" &&
        child.type !== "StaticBlock",
    );
  });

/**
 * Cyclomatic complexity of a function, counted as oxlint's `complexity` rule counts it.
 * It starts at 1 and adds 1 for each `if`, conditional expression, `catch`, loop, logical operator
 * (`&&`, `||`, `??` and their assignments), default value and optional chain (`?.`).
 * A `switch` adds 1 for each non-default `case` in the classic variant, and 1 in all in the modified one.
 * Functions nested in it are not counted.
 */
export const cyclomaticComplexity = (
  fn: FunctionNode,
  variant: ComplexityVariant,
): number => {
  let complexity = 1;
  const stack: Node[] = [...ownChildren(fn as Node)];
  while (stack.length > 0) {
    const node = stack.pop() as Node;
    complexity += weightOf(node, variant);
    stack.push(...ownChildren(node));
  }
  return complexity;
};
