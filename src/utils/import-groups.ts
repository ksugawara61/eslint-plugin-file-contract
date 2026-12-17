import type { ImportDescription } from "../messages.ts";

/** Allows the modules that match a glob. */
export type ImportFromEntry = {
  from: string;
  names?: string[];
  not?: string[];
  typeOnly?: boolean;
};

/**
 * Allows the modules of a named group in `settings["file-contract"].importGroups`.
 * `names` and `typeOnly` replace those of each module in the group, and `not` is added to theirs.
 */
export type ImportGroupEntry = {
  group: string;
  names?: string[];
  not?: string[];
  typeOnly?: boolean;
};

export type ImportEntry = ImportFromEntry | ImportGroupEntry;

/** Named groups of modules, shared by every `file-contract` rule through settings. */
export type ImportGroups = Record<string, ImportFromEntry[]>;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isStringArray = (value: unknown) =>
  value === undefined ||
  (Array.isArray(value) && value.every((item) => typeof item === "string"));

const isFromEntry = (value: unknown): value is ImportFromEntry =>
  isObject(value) &&
  typeof value.from === "string" &&
  isStringArray(value.names) &&
  isStringArray(value.not) &&
  (value.typeOnly === undefined || typeof value.typeOnly === "boolean") &&
  Object.keys(value).every((key) =>
    ["from", "names", "not", "typeOnly"].includes(key),
  );

/**
 * Reads `settings["file-contract"].importGroups`.
 * Throws when it is not an object of arrays of `{ from, names?, not?, typeOnly? }`.
 */
export const resolveImportGroups = (settings: unknown): ImportGroups => {
  const shared = isObject(settings) ? settings["file-contract"] : undefined;
  const groups = isObject(shared) ? shared.importGroups : undefined;
  if (groups === undefined) return {};
  if (!isObject(groups)) {
    throw new TypeError(
      'settings["file-contract"].importGroups must be an object of arrays of import entries.',
    );
  }
  for (const [name, entries] of Object.entries(groups)) {
    if (!Array.isArray(entries) || !entries.every(isFromEntry)) {
      throw new TypeError(
        `settings["file-contract"].importGroups["${name}"] must be an array of { from, names?, not?, typeOnly? }.`,
      );
    }
  }
  return groups as ImportGroups;
};

const isGroupEntry = (entry: ImportEntry): entry is ImportGroupEntry =>
  "group" in entry;

const applyGroupEntry = (
  member: ImportFromEntry,
  { names, not, typeOnly }: ImportGroupEntry,
): ImportFromEntry => {
  const excluded = [...(member.not ?? []), ...(not ?? [])];
  return {
    ...member,
    ...(names ? { names } : {}),
    ...(excluded.length > 0 ? { not: excluded } : {}),
    ...(typeOnly ? { typeOnly } : {}),
  };
};

export type ExpandedImports = {
  /** Each entry as written, a group with the modules it allows, for messages. */
  descriptions: ImportDescription[];
  /** The modules allowed, with each group replaced by its modules. */
  entries: ImportFromEntry[];
};

/**
 * Replaces each group entry with the modules of its group.
 * Throws when a group is not in `groups`.
 */
export const expandImports = (
  imports: ImportEntry[],
  groups: ImportGroups,
  role: string,
): ExpandedImports => {
  const expanded = imports.map((entry) => {
    if (!isGroupEntry(entry)) return { description: entry, entries: [entry] };
    const members = groups[entry.group];
    if (!members) {
      throw new Error(
        `${role}: the import group "${entry.group}" is not defined in settings["file-contract"].importGroups.`,
      );
    }
    const entries = members.map((member) => applyGroupEntry(member, entry));
    return { description: { ...entry, members }, entries };
  });
  return {
    descriptions: expanded.map(({ description }) => description),
    entries: expanded.flatMap(({ entries }) => entries),
  };
};
