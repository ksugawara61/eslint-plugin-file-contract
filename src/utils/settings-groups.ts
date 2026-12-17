export const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Reads named groups from `settings["file-contract"][key]`: an object whose values are arrays of entries.
 * Throws when it has another shape, naming the entry shape in the message.
 */
export const resolveSettingsGroups = <Entry>(
  settings: unknown,
  key: string,
  isEntry: (value: unknown) => value is Entry,
  entryShape: string,
): Record<string, Entry[]> => {
  const shared = isObject(settings) ? settings["file-contract"] : undefined;
  const groups = isObject(shared) ? shared[key] : undefined;
  if (groups === undefined) return {};
  if (!isObject(groups)) {
    throw new TypeError(
      `settings["file-contract"].${key} must be an object of arrays of ${entryShape}.`,
    );
  }
  for (const [name, entries] of Object.entries(groups)) {
    if (!Array.isArray(entries) || !entries.every(isEntry)) {
      throw new TypeError(
        `settings["file-contract"].${key}["${name}"] must be an array of ${entryShape}.`,
      );
    }
  }
  return groups as Record<string, Entry[]>;
};
