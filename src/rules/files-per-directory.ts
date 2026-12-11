import { readdirSync } from "node:fs";
import { basename, dirname } from "node:path";
import { defineRule } from "@oxlint/plugins";
import {
  type Locale,
  LOCALE_SCHEMA,
  messagesFor,
  resolveLocale,
} from "../messages.ts";
import { globToRegExp } from "../utils/glob.ts";

export type FilesPerDirectoryGroup = {
  /** Globs matched against file names, such as `*.stories.tsx`. */
  files: string[];
  /** The most files of this group one directory may hold. Omit it for no limit. */
  max?: number;
};

export type FilesPerDirectoryOptions = {
  groups: FilesPerDirectoryGroup[];
  locale?: Locale;
};

const listFiles = (directory: string): string[] => {
  try {
    return readdirSync(directory, { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name)
      .toSorted();
  } catch {
    return [];
  }
};

/**
 * Limits how many files of each group one directory may hold.
 * Each file name counts toward the first group whose `files` it matches, so put narrower groups first.
 */
export const filesPerDirectory = defineRule({
  create: (context) => {
    const [rawOptions] = context.options as [FilesPerDirectoryOptions?];
    if (!rawOptions) return {};
    const options = {
      ...rawOptions,
      locale: resolveLocale(rawOptions.locale, context.settings),
    };
    const filename = context.filename.replaceAll("\\", "/");
    const matchers = options.groups.map((group) =>
      group.files.map((glob) => globToRegExp(glob)),
    );
    const groupOf = (name: string) =>
      matchers.findIndex((globs) => globs.some((glob) => glob.test(name)));
    const index = groupOf(basename(filename));
    const group = options.groups[index];
    if (group?.max === undefined) return {};
    const { max } = group;
    const siblings = listFiles(dirname(filename)).filter(
      (name) => groupOf(name) === index,
    );
    if (siblings.length <= max) return {};
    return {
      Program: (program) => {
        context.report({
          message: messagesFor(options.locale).tooManyFiles(
            group.files,
            max,
            siblings,
          ),
          node: program,
        });
      },
    };
  },
  meta: {
    docs: {
      description: "Limit how many files of each kind one directory may hold",
      url: "https://github.com/ksugawara61/eslint-plugin-file-contract#files-per-directory",
    },
    schema: [
      {
        additionalProperties: false,
        properties: {
          groups: {
            items: {
              additionalProperties: false,
              properties: {
                files: {
                  items: { type: "string" },
                  minItems: 1,
                  type: "array",
                },
                max: { minimum: 0, type: "integer" },
              },
              required: ["files"],
              type: "object",
            },
            type: "array",
          },
          locale: LOCALE_SCHEMA,
        },
        required: ["groups"],
        type: "object",
      },
    ],
    type: "problem",
  },
});
