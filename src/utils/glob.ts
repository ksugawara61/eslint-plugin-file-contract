export const escapeRegExp = (text: string) =>
  text.replaceAll(/[.+?^${}()|[\]\\]/g, String.raw`\$&`);

const startsSegment = (glob: string, offset: number) =>
  offset === 0 || glob[offset - 1] === "/";

const tokenToRegExp = (token: string, offset: number, glob: string) => {
  if (token === "**") return ".*";
  if (token === "*") {
    return startsSegment(glob, offset) ? String.raw`(?!\.)[^/]*` : "[^/]*";
  }
  return escapeRegExp(token);
};

/**
 * `**` matches any string across `/`, including paths with `.` and `..`.
 * `*` does not cross `/`. A leading `*` in a name does not match names starting with `.` (including `.` and `..`).
 */
export const globToRegExp = (glob: string): RegExp =>
  new RegExp(
    `^${glob.replaceAll(/\*\*|\*|[^*]+/g, (token, offset: number) =>
      tokenToRegExp(token, offset, glob),
    )}$`,
  );
