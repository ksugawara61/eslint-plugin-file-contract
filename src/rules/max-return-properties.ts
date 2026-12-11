import { defineRule } from "@oxlint/plugins";
import {
  type Locale,
  LOCALE_SCHEMA,
  messagesFor,
  resolveLocale,
} from "../messages.ts";
import { enclosingFunction, type FunctionNode } from "../utils/ast.ts";
import {
  collectLocalTypes,
  functionName,
  type LocalTypes,
  ownReturnPropertyCounts,
  type PropertyCount,
  returnedObjectCount,
} from "../utils/object-size.ts";

export type MaxReturnPropertiesOptions = {
  locale?: Locale;
  /** The most properties an object a function returns may have. Default: 10. */
  max?: number;
};

const DEFAULT_MAX = 10;

/**
 * Limits how many properties the object a function returns may have, such as what a custom hook returns.
 * It counts the properties of each returned object literal (a spread counts as 1),
 * and those of the return type when it is written inline or declared in the same file.
 */
export const maxReturnProperties = defineRule({
  create: (context) => {
    const [options] = context.options as [MaxReturnPropertiesOptions?];
    const max = options?.max ?? DEFAULT_MAX;
    const messages = messagesFor(
      resolveLocale(options?.locale, context.settings),
    );
    let locals: LocalTypes = new Map();
    const report = (owner: FunctionNode, counts: PropertyCount[]) => {
      for (const { count, node } of counts) {
        if (count <= max) continue;
        context.report({
          message: messages.tooManyReturnProperties(
            functionName(owner),
            count,
            max,
          ),
          node,
        });
      }
    };
    const checkFunction = (node: FunctionNode) =>
      report(node, ownReturnPropertyCounts(node, locals));
    return {
      ArrowFunctionExpression: checkFunction,
      FunctionDeclaration: checkFunction,
      FunctionExpression: checkFunction,
      Program: (program) => {
        locals = collectLocalTypes(program);
      },
      ReturnStatement: (node) => {
        const owner = enclosingFunction(node);
        if (owner) report(owner, returnedObjectCount(node.argument));
      },
    };
  },
  meta: {
    docs: {
      description:
        "Limit how many properties the object a function returns may have",
      url: "https://github.com/ksugawara61/eslint-plugin-file-contract#max-return-properties",
    },
    schema: [
      {
        additionalProperties: false,
        properties: {
          locale: LOCALE_SCHEMA,
          max: { minimum: 0, type: "integer" },
        },
        type: "object",
      },
    ],
    type: "suggestion",
  },
});
