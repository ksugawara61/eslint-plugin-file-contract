import type { FunctionNode, Node } from "./ast.ts";

/** The keys of each node type's children, in source order. */
export type VisitorKeys = Readonly<Record<string, readonly string[]>>;

const LOOPS = new Set([
  "DoWhileStatement",
  "ForInStatement",
  "ForOfStatement",
  "ForStatement",
  "WhileStatement",
]);

/** Children of a loop that run in the loop's body, one level deeper. */
const LOOP_BODIES = new Set(["body"]);

const isNode = (value: unknown): value is Node =>
  typeof value === "object" && value !== null && "type" in value;

/** The operators of a chain of logical expressions, in source order. */
const logicalOperators = (node: Node): string[] =>
  node.type === "LogicalExpression"
    ? [
        ...logicalOperators(node.left),
        node.operator,
        ...logicalOperators(node.right),
      ]
    : [];

/** The operands of a chain of logical expressions, in source order. */
const logicalOperands = (node: Node): Node[] =>
  node.type === "LogicalExpression"
    ? [...logicalOperands(node.left), ...logicalOperands(node.right)]
    : [node];

/** 1 for each run of the same operator: `a && b && c` is 1, `a && b || c` is 2. */
const sequenceScore = (operators: string[]) =>
  operators.filter((operator, index) => operator !== operators[index - 1])
    .length;

/**
 * Cognitive complexity of a function, as SonarSource's specification defines it.
 * - `if`, conditional expressions, `switch`, loops and `catch` add 1 plus the nesting level, and nest what they contain.
 * - `else if` and `else` add 1, without the nesting level, and nest what they contain.
 * - `break` and `continue` with a label add 1.
 * - Each sequence of the same logical operator (`&&`, `||`, `??`) adds 1, parentheses or not.
 * Functions nested in it are counted on their own, as separate functions, and add nothing to it.
 * Recursion is not counted.
 */
export const cognitiveComplexity = (
  fn: FunctionNode,
  visitorKeys: VisitorKeys,
): number => {
  const childrenOf = (node: Node) =>
    (visitorKeys[node.type] ?? []).flatMap((key) => {
      const value = (node as unknown as Record<string, unknown>)[key];
      return (Array.isArray(value) ? value : [value])
        .filter(isNode)
        .map((child) => ({ child, key }));
    });

  const visitChildren = (
    node: Node,
    nesting: number,
    nestedKeys: ReadonlySet<string> = new Set(),
  ): number =>
    childrenOf(node).reduce(
      (sum, { child, key }) =>
        sum + visit(child, nestedKeys.has(key) ? nesting + 1 : nesting),
      0,
    );

  const visitIf = (node: Node & { type: "IfStatement" }, nesting: number) => {
    let score = visit(node.test, nesting) + visit(node.consequent, nesting + 1);
    let { alternate } = node;
    while (alternate) {
      score += 1;
      if (alternate.type !== "IfStatement") {
        return score + visit(alternate, nesting + 1);
      }
      score +=
        visit(alternate.test, nesting) +
        visit(alternate.consequent, nesting + 1);
      ({ alternate } = alternate);
    }
    return score;
  };

  const visit = (node: Node, nesting: number): number => {
    switch (node.type) {
      case "IfStatement":
        return 1 + nesting + visitIf(node, nesting);
      case "ConditionalExpression":
        return (
          1 +
          nesting +
          visit(node.test, nesting) +
          visit(node.consequent, nesting + 1) +
          visit(node.alternate, nesting + 1)
        );
      case "SwitchStatement":
        return (
          1 +
          nesting +
          visit(node.discriminant, nesting) +
          node.cases.reduce((sum, item) => sum + visit(item, nesting + 1), 0)
        );
      case "CatchClause":
        return 1 + nesting + visitChildren(node, nesting, new Set(["body"]));
      case "BreakStatement":
      case "ContinueStatement":
        return node.label ? 1 : 0;
      case "LogicalExpression":
        return (
          sequenceScore(logicalOperators(node)) +
          logicalOperands(node).reduce(
            (sum, operand) => sum + visit(operand, nesting),
            0,
          )
        );
      case "ArrowFunctionExpression":
      case "FunctionExpression":
      case "FunctionDeclaration":
        return 0;
      default:
        if (LOOPS.has(node.type)) {
          return 1 + nesting + visitChildren(node, nesting, LOOP_BODIES);
        }
        return visitChildren(node, nesting);
    }
  };

  return visitChildren(fn, 0);
};

export type CognitiveVariant = "biome" | "sonar";

export type CognitiveLimit =
  | number
  | { max: number; variant?: CognitiveVariant };

export type CognitiveLimitOptions = { max: number; variant: CognitiveVariant };

export const COGNITIVE_LIMIT_SCHEMA = {
  oneOf: [
    { minimum: 0, type: "integer" },
    {
      additionalProperties: false,
      properties: {
        max: { minimum: 0, type: "integer" },
        variant: { enum: ["biome", "sonar"], type: "string" },
      },
      required: ["max"],
      type: "object",
    },
  ],
} as const;

export const normalizeCognitiveLimit = (
  limit: CognitiveLimit,
): CognitiveLimitOptions =>
  typeof limit === "number"
    ? { max: limit, variant: "sonar" }
    : { max: limit.max, variant: limit.variant ?? "sonar" };

/** Constructs that add 1 plus the nesting depth in Biome, and nest what is inside them. */
const BIOME_NESTING_STRUCTURES = new Set([
  "CatchClause",
  "ConditionalExpression",
  "DoWhileStatement",
  "ForInStatement",
  "ForOfStatement",
  "ForStatement",
  "IfStatement",
  "SwitchStatement",
  "WhileStatement",
]);

type BiomeState = {
  fn: FunctionNode;
  lastOperator: string | undefined;
  nesting: number;
  score: number;
};

/** In Biome, `finally`, `with`, and `break` / `continue` with a label add 1 whatever the nesting. */
const isBiomeFlatPenalty = (node: Node) => {
  if (node.type === "WithStatement") return true;
  if (node.type === "BreakStatement" || node.type === "ContinueStatement") {
    return node.label !== null;
  }
  return (
    node.type === "BlockStatement" &&
    node.parent.type === "TryStatement" &&
    node.parent.finalizer === node
  );
};

const isFunctionNode = (node: Node): node is FunctionNode =>
  node.type === "ArrowFunctionExpression" ||
  node.type === "FunctionExpression" ||
  node.type === "FunctionDeclaration";

/**
 * The cognitive complexity of every function in a tree, counted as Biome's `noExcessiveCognitiveComplexity` counts it.
 * It differs from SonarSource's specification in a few ways:
 * - `finally` and `with` add 1.
 * - Parentheses split a sequence of logical operators.
 * - A nested function starts one level deeper than where it is.
 * - Leaving an `else` also takes one level off the nesting, so what follows an `if` / `else` counts shallower.
 */
export const biomeCognitiveComplexities = (
  root: Node,
  {
    isParenthesized,
    visitorKeys,
  }: { isParenthesized: (node: Node) => boolean; visitorKeys: VisitorKeys },
): Map<FunctionNode, number> => {
  const scores = new Map<FunctionNode, number>();
  const stack: BiomeState[] = [];

  const children = (node: Node): Node[] =>
    (visitorKeys[node.type] ?? []).flatMap((key) => {
      const value = (node as unknown as Record<string, unknown>)[key];
      return (Array.isArray(value) ? value : [value]).filter(isNode);
    });

  const scoreNode = (state: BiomeState, node: Node) => {
    if (BIOME_NESTING_STRUCTURES.has(node.type)) {
      state.score += 1 + state.nesting;
      state.nesting += 1;
      state.lastOperator = undefined;
      return;
    }
    if (isBiomeFlatPenalty(node)) state.score += 1;
    if (node.type !== "LogicalExpression") {
      state.lastOperator = undefined;
      return;
    }
    if (isParenthesized(node)) state.lastOperator = undefined;
    if (state.lastOperator !== node.operator) {
      state.score += 1;
      state.lastOperator = node.operator;
    }
  };

  const enter = (node: Node) => {
    const parent = stack.at(-1);
    if (isFunctionNode(node)) {
      stack.push({
        fn: node,
        lastOperator: undefined,
        nesting: parent ? parent.nesting + 1 : 0,
        score: 0,
      });
    }
    const state = stack.at(-1);
    if (state) scoreNode(state, node);
  };

  const leave = (node: Node) => {
    if (isFunctionNode(node)) {
      const state = stack.pop();
      if (state) scores.set(state.fn, state.score);
      return;
    }
    const state = stack.at(-1);
    if (state && BIOME_NESTING_STRUCTURES.has(node.type)) {
      state.nesting = Math.max(0, state.nesting - 1);
    }
  };

  const visitElse = (alternate: Node) => {
    const state = stack.at(-1);
    const isElseIf = alternate.type === "IfStatement";
    if (state) {
      if (isElseIf) state.nesting = Math.max(0, state.nesting - 1);
      else state.score += 1;
    }
    visit(alternate);
    if (state) {
      state.nesting = isElseIf
        ? state.nesting + 1
        : Math.max(0, state.nesting - 1);
    }
  };

  const visit = (node: Node): void => {
    enter(node);
    for (const child of children(node)) {
      if (node.type === "IfStatement" && child === node.alternate) {
        visitElse(child);
      } else {
        visit(child);
      }
    }
    leave(node);
  };

  visit(root);
  return scores;
};
