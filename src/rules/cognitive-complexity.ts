import { defineRule } from "@oxlint/plugins";
import {
  type Locale,
  LOCALE_SCHEMA,
  messagesFor,
  resolveLocale,
} from "../messages.ts";
import { type FunctionNode, isFunction, type Node } from "../utils/ast.ts";
import {
  biomeCognitiveComplexities,
  type CognitiveVariant,
  cognitiveComplexity,
} from "../utils/cognitive-complexity.ts";
import { functionName } from "../utils/object-size.ts";

export type CognitiveComplexityOptions = {
  locale?: Locale;
  /** The highest cognitive complexity a function may have. Default: 15. */
  max?: number;
  /** `"sonar"` (default) follows SonarSource's specification; `"biome"` counts as Biome does. */
  variant?: CognitiveVariant;
};

const DEFAULT_MAX = 15;

/**
 * Limits the cognitive complexity of every function, nested ones included, each counted on its own.
 * See the `cognitiveComplexity` option of `file-contract` for how it is counted.
 */
export const cognitiveComplexityRule = defineRule({
  create: (context) => {
    const [options] = context.options as [CognitiveComplexityOptions?];
    const max = options?.max ?? DEFAULT_MAX;
    const variant = options?.variant ?? "sonar";
    const messages = messagesFor(
      resolveLocale(options?.locale, context.settings),
    );
    const report = (fn: FunctionNode, score: number) => {
      if (score <= max) return;
      context.report({
        message: messages.tooCognitivelyComplex(
          undefined,
          functionName(fn),
          score,
          max,
        ),
        node: fn,
      });
    };
    const { sourceCode } = context;
    if (variant === "biome") {
      return {
        Program: (program) => {
          const scores = biomeCognitiveComplexities(program as Node, {
            isParenthesized: (node) =>
              sourceCode.getTokenBefore(node)?.value === "(" &&
              sourceCode.getTokenAfter(node)?.value === ")",
            visitorKeys: sourceCode.visitorKeys,
          });
          for (const [fn, score] of scores) report(fn, score);
        },
      };
    }
    const check = (node: Node) => {
      if (isFunction(node)) {
        report(node, cognitiveComplexity(node, sourceCode.visitorKeys));
      }
    };
    return {
      ArrowFunctionExpression: check,
      FunctionDeclaration: check,
      FunctionExpression: check,
    };
  },
  meta: {
    docs: {
      description: "Limit the cognitive complexity of each function",
      url: "https://github.com/ksugawara61/eslint-plugin-file-contract#cognitive-complexity",
    },
    schema: [
      {
        additionalProperties: false,
        properties: {
          locale: LOCALE_SCHEMA,
          max: { minimum: 0, type: "integer" },
          variant: { enum: ["biome", "sonar"], type: "string" },
        },
        type: "object",
      },
    ],
    type: "suggestion",
  },
});
