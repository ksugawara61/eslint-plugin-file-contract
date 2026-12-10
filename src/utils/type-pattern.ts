import { escapeRegExp } from "./glob.ts";

export const normalizeTypeText = (text: string) =>
  text
    .replaceAll(/\s+/g, " ")
    .replaceAll(/([<([{]) /g, "$1")
    .replaceAll(/,? ?([>)\]}])/g, "$1")
    .trim();

export const typePatternToRegExp = (pattern: string): RegExp =>
  new RegExp(
    `^${pattern
      .split("*")
      .map(escapeRegExp)
      .join(String.raw`[\w$.]+`)}$`,
  );

export const matchesTypePattern = (
  patterns: string[],
  text: string | undefined,
) =>
  text !== undefined &&
  patterns.some((pattern) =>
    typePatternToRegExp(pattern).test(normalizeTypeText(text)),
  );
