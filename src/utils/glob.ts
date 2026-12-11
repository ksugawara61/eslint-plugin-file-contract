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

const globSource = (glob: string, segmentStart: boolean): string => {
  let source = "";
  let index = 0;
  const atSegmentStart = () =>
    index === 0 ? segmentStart : glob[index - 1] === "/";
  while (index < glob.length) {
    const quantifier = REPEAT_QUANTIFIERS[glob[index] ?? ""];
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
 */
export const globToRegExp = (glob: string): RegExp =>
  new RegExp(`^${globSource(glob, true)}$`);
