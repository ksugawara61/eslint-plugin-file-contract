import { defineRule } from "@oxlint/plugins";
import {
  type Locale,
  LOCALE_SCHEMA,
  messagesFor,
  resolveLocale,
} from "../messages.ts";
import { globToRegExp } from "../utils/glob.ts";

export type AllowedFilesOptions = {
  allowed: string[];
  locale?: Locale;
  scope: string;
};

const pathInScope = (filename: string, scope: string): string | null => {
  const marker = `/${scope}/`;
  const normalized = filename.replaceAll("\\", "/");
  const index = normalized.indexOf(marker);
  return index === -1 ? null : normalized.slice(index + marker.length);
};

/**
 * Declares an allowlist of files that may exist under scope and reports any file not on it.
 * The allowlist is written as globs relative to scope.
 */
export const allowedFiles = defineRule({
  create: (context) => {
    const [rawOptions] = context.options as [AllowedFilesOptions?];
    if (!rawOptions) return {};
    const options = {
      ...rawOptions,
      locale: resolveLocale(rawOptions.locale, context.settings),
    };
    const path = pathInScope(context.filename, options.scope);
    if (path === null) return {};
    if (options.allowed.some((glob) => globToRegExp(glob).test(path))) {
      return {};
    }
    return {
      Program: (program) => {
        context.report({
          message: messagesFor(options.locale).fileNotAllowed(
            options.scope,
            path,
            options.allowed,
          ),
          node: program,
        });
      },
    };
  },
  meta: {
    docs: {
      description:
        "Declare an allowlist of files that may exist under a directory",
      url: "https://github.com/ksugawara61/eslint-plugin-file-contract#allowed-files",
    },
    schema: [
      {
        additionalProperties: false,
        properties: {
          allowed: { items: { type: "string" }, type: "array" },
          locale: LOCALE_SCHEMA,
          scope: { type: "string" },
        },
        required: ["allowed", "scope"],
        type: "object",
      },
    ],
    type: "problem",
  },
});
