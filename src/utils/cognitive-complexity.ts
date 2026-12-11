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
