export type LineLimit =
  | number
  | { max: number; skipBlankLines?: boolean; skipComments?: boolean };

export type LineLimitOptions = {
  max: number;
  skipBlankLines: boolean;
  skipComments: boolean;
};

export const LINE_LIMIT_SCHEMA = {
  oneOf: [
    { minimum: 0, type: "integer" },
    {
      additionalProperties: false,
      properties: {
        max: { minimum: 0, type: "integer" },
        skipBlankLines: { type: "boolean" },
        skipComments: { type: "boolean" },
      },
      required: ["max"],
      type: "object",
    },
  ],
} as const;

export const normalizeLineLimit = (limit: LineLimit): LineLimitOptions =>
  typeof limit === "number"
    ? { max: limit, skipBlankLines: false, skipComments: false }
    : {
        max: limit.max,
        skipBlankLines: limit.skipBlankLines ?? false,
        skipComments: limit.skipComments ?? false,
      };

const LINE_BREAK = /\r\n|[\r\n\u2028\u2029]/u;
const LINE_BREAKS = new RegExp(LINE_BREAK.source, "gu");

type Comment = { range: readonly [number, number] };

export type SourceLines = {
  /** Each line of the file, and the same line with comments blanked out. */
  lines: { code: string; text: string }[];
  lineStarts: number[];
};

/** Splits a file into lines, keeping a copy of each line without its comments. */
export const sourceLinesOf = (
  text: string,
  comments: readonly Comment[],
): SourceLines => {
  const parts: string[] = [];
  let offset = 0;
  for (const { range } of comments) {
    const [start, end] = range;
    parts.push(
      text.slice(offset, start),
      text.slice(start, end).replace(/[^\r\n\u2028\u2029]/gu, " "),
    );
    offset = end;
  }
  const code = parts.join("") + text.slice(offset);
  const textLines = text.split(LINE_BREAK);
  const codeLines = code.split(LINE_BREAK);
  const lineStarts = [0];
  for (const match of text.matchAll(LINE_BREAKS)) {
    lineStarts.push((match.index ?? 0) + match[0].length);
  }
  return {
    lineStarts,
    lines: textLines.map((line, index) => ({
      code: codeLines[index] ?? "",
      text: line,
    })),
  };
};

const isCounted = (
  { code, text }: SourceLines["lines"][number],
  { skipBlankLines, skipComments }: LineLimitOptions,
) => {
  if (text.trim() === "") return !skipBlankLines;
  return !(skipComments && code.trim() === "");
};

/** The 1-based line numbers counted between two lines, both included. */
export const countedLines = (
  source: SourceLines,
  [startLine, endLine]: [number, number],
  options: LineLimitOptions,
): number[] => {
  const counted: number[] = [];
  for (let line = startLine; line <= endLine; line += 1) {
    const entry = source.lines[line - 1];
    if (entry && isCounted(entry, options)) counted.push(line);
  }
  return counted;
};

/** The lines of the whole file, without the empty line after a final line break. */
export const fileLineRange = (source: SourceLines): [number, number] => {
  const { lines } = source;
  const last =
    lines.length > 1 && lines.at(-1)?.text === ""
      ? lines.length - 1
      : lines.length;
  return [1, last];
};
