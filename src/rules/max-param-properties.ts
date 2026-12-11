import { defineRule } from "@oxlint/plugins";
import {
  type Locale,
  LOCALE_SCHEMA,
  messagesFor,
  resolveLocale,
} from "../messages.ts";
import type { FunctionNode, Node } from "../utils/ast.ts";
import {
  collectLocalTypes,
  functionName,
  type LocalTypes,
  typePropertyCount,
} from "../utils/object-size.ts";

export type MaxParamPropertiesOptions = {
  locale?: Locale;
  /** The most properties one object parameter may have. Default: 7. */
  max?: number;
};

const DEFAULT_MAX = 7;

const patternPropertyCount = (pattern: Node): number =>
  pattern.type === "ObjectPattern"
    ? pattern.properties.filter((property) => property.type !== "RestElement")
        .length
    : 0;

const annotationOf = (pattern: Node): Node | undefined =>
  pattern.type === "Identifier" || pattern.type === "ObjectPattern"
    ? (pattern.typeAnnotation?.typeAnnotation ?? undefined)
    : undefined;

/** `Props` in `const Menu: FC<Props> = (props) => ...`, which types the first parameter. */
const variableTypeArgument = (node: FunctionNode): Node | undefined => {
  const { parent } = node;
  if (parent.type !== "VariableDeclarator" || parent.id.type !== "Identifier") {
    return undefined;
  }
  const type = parent.id.typeAnnotation?.typeAnnotation;
  return type?.type === "TSTypeReference"
    ? type.typeArguments?.params[0]
    : undefined;
};

/**
 * Limits how many properties an object parameter may have, so that a function, a hook or a component does not take too much at once.
 * A parameter counts as the larger of its destructured keys (without the rest element)
 * and the properties of its type, when the type is written inline or declared in the same file.
 */
export const maxParamProperties = defineRule({
  create: (context) => {
    const [options] = context.options as [MaxParamPropertiesOptions?];
    const max = options?.max ?? DEFAULT_MAX;
    const messages = messagesFor(
      resolveLocale(options?.locale, context.settings),
    );
    let locals: LocalTypes = new Map();
    const check = (node: FunctionNode) => {
      node.params.forEach((param, index) => {
        const pattern =
          param.type === "AssignmentPattern" ? param.left : (param as Node);
        const type =
          annotationOf(pattern) ??
          (index === 0 ? variableTypeArgument(node) : undefined);
        const count = Math.max(
          patternPropertyCount(pattern),
          type ? typePropertyCount(type, locals) : 0,
        );
        if (count <= max) return;
        context.report({
          message: messages.tooManyParamProperties(
            functionName(node),
            index + 1,
            count,
            max,
          ),
          node: param,
        });
      });
    };
    return {
      ArrowFunctionExpression: check,
      FunctionDeclaration: check,
      FunctionExpression: check,
      Program: (program) => {
        locals = collectLocalTypes(program);
      },
    };
  },
  meta: {
    docs: {
      description: "Limit how many properties an object parameter may have",
      url: "https://github.com/ksugawara61/eslint-plugin-file-contract#max-param-properties",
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
