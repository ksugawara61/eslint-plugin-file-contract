export const escapeRegExp = (text: string) =>
  text.replaceAll(/[.+?^${}()|[\]\\]/g, String.raw`\$&`);

const REPEAT_QUANTIFIERS: Record<string, string> = { "*": "*", "+": "+" };

/** Index of the `)` closing the group whose `(` is at open, or -1 */
const closingParen = (glob: string, open: number) => {
  let depth = 0;
  for (let index = open; index < glob.length; index += 1) {
    if (glob[index] === "(") depth += 1;
    if (glob[index] === ")") depth -= 1;
    if (depth === 0) return index;
  }
  return -1;
};

/** Splits on `|` outside nested groups */
const splitAlternatives = (body: string) => {
  const alternatives: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < body.length; index += 1) {
    if (body[index] === "(") depth += 1;
    if (body[index] === ")") depth -= 1;
    if (body[index] === "|" && depth === 0) {
      alternatives.push(body.slice(start, index));
      start = index + 1;
    }
  }
  alternatives.push(body.slice(start));
  return alternatives;
};

/** Index of the `]` closing the class whose `[` is at open, or -1 */
const closingBracket = (glob: string, open: number) => {
  const first = glob[open + 1] === "!" || glob[open + 1] === "^" ? 2 : 1;
  for (let index = open + first; index < glob.length; index += 1) {
    if (glob[index] === "/") return -1;
    if (glob[index] === "]" && index > open + first) return index;
  }
  return -1;
};

const escapeClassChar = (char: string) =>
  /[\\\]^-]/.test(char) ? `\\${char}` : char;

/** `[a-z]` and `[!a-z]` as a RegExp class that never matches `/` */
const classSource = (body: string, leadingDot: boolean) => {
  const negated = body.startsWith("!") || body.startsWith("^");
  const chars = [...(negated ? body.slice(1) : body)];
  let members = "";
  for (let index = 0; index < chars.length; index += 1) {
    const isRange = chars[index + 1] === "-" && index + 2 < chars.length;
    members += isRange
      ? `${escapeClassChar(chars[index] ?? "")}-${escapeClassChar(chars[index + 2] ?? "")}`
      : escapeClassChar(chars[index] ?? "");
    if (isRange) index += 2;
  }
  if (!negated) return `[${members}]`;
  return `${leadingDot ? String.raw`(?!\.)` : ""}[^/${members}]`;
};

const globSource = (glob: string, segmentStart: boolean): string => {
  let source = "";
  let index = 0;
  const atSegmentStart = () =>
    index === 0 ? segmentStart : glob[index - 1] === "/";
  while (index < glob.length) {
    const quantifier = REPEAT_QUANTIFIERS[glob[index] ?? ""];
    const bracket = glob[index] === "[" ? closingBracket(glob, index) : -1;
    const close =
      quantifier && glob[index + 1] === "("
        ? closingParen(glob, index + 1)
        : -1;
    if (quantifier && close !== -1) {
      const start = atSegmentStart();
      const alternatives = splitAlternatives(glob.slice(index + 2, close)).map(
        (alternative) => globSource(alternative, start),
      );
      source += `(?:${alternatives.join("|")})${quantifier}`;
      index = close + 1;
    } else if (bracket !== -1) {
      source += classSource(glob.slice(index + 1, bracket), atSegmentStart());
      index = bracket + 1;
    } else if (glob[index] === "\\" && index + 1 < glob.length) {
      source += escapeRegExp(glob[index + 1] ?? "").replace(
        "*",
        String.raw`\*`,
      );
      index += 2;
    } else if (glob.startsWith("**", index)) {
      source += ".*";
      index += 2;
    } else if (glob[index] === "*") {
      source += atSegmentStart() ? String.raw`(?!\.)[^/]*` : "[^/]*";
      index += 1;
    } else {
      source += escapeRegExp(glob[index] ?? "");
      index += 1;
    }
  }
  return source;
};

/**
 * `**` matches any string across `/`, including paths with `.` and `..`.
 * `*` does not cross `/`. A leading `*` in a name does not match names starting with `.` (including `.` and `..`).
 * `*(pattern)` repeats pattern zero or more times, and `+(pattern)` one or more times.
 * The pattern may list alternatives with `|`, such as `*(features/*|widgets/*)`.
 * `[a-z]` matches one character of a class, and `[!a-z]` or `[^a-z]` one character outside it; neither matches `/`.
 * A negated class at the start of a path segment does not match `.`.
 * `\` makes the next character literal, such as `\[id\].tsx`.
 */
export const globToRegExp = (glob: string): RegExp =>
  new RegExp(`^${globSource(glob, true)}$`);
