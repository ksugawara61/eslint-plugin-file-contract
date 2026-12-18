import type { DeclarationKind, ExportDescription } from "../messages.ts";
import type { ExportEntry } from "../rules/file-contract.ts";
import { isObject, resolveSettingsGroups } from "./settings-groups.ts";

/**
 * Allows the exports of a named group in `settings["file-contract"].exportGroups`.
 * Every other field replaces that field of each entry in the group, such as `name` or `propValues`.
 */
export type ExportGroupEntry = Partial<ExportEntry> & { group: string };

export type ExportContractEntry = ExportEntry | ExportGroupEntry;

/** Named groups of export entries, shared by every `file-contract` rule through settings. */
export type ExportGroups = Record<string, ExportEntry[]>;

const DECLARATION_KINDS: readonly DeclarationKind[] = [
  "constant",
  "errorClass",
  "function",
  "type",
];

const exportEntryGuard =
  (keys: ReadonlySet<string>) =>
  (value: unknown): value is ExportEntry =>
    isObject(value) &&
    DECLARATION_KINDS.includes(value.kind as DeclarationKind) &&
    Object.keys(value).every((key) => keys.has(key));

/**
 * Reads `settings["file-contract"].exportGroups`.
 * Throws when it is not an object of arrays of export entries with a `kind` and only the given keys.
 * The fields' values are not checked further.
 */
export const resolveExportGroups = (
  settings: unknown,
  entryKeys: ReadonlySet<string>,
): ExportGroups =>
  resolveSettingsGroups(
    settings,
    "exportGroups",
    exportEntryGuard(entryKeys),
    "export entries with a kind",
  );

const isGroupEntry = (entry: ExportContractEntry): entry is ExportGroupEntry =>
  "group" in entry;

export type ExpandedExports = {
  /** Each entry as written, a group with the entries it allows, for messages. */
  descriptions: ExportDescription[];
  /** The entries allowed, with each group replaced by its entries. */
  entries: ExportEntry[];
};

/**
 * Replaces each group entry with the entries of its group, with the group entry's fields over theirs.
 * Throws when a group is not in `groups`.
 */
export const expandExports = (
  exports: ExportContractEntry[],
  groups: ExportGroups,
  role: string,
): ExpandedExports => {
  const expanded = exports.map((entry) => {
    if (!isGroupEntry(entry)) return { description: entry, entries: [entry] };
    const { group, ...fields } = entry;
    const members = groups[group];
    if (!members) {
      throw new Error(
        `${role}: the export group "${group}" is not defined in settings["file-contract"].exportGroups.`,
      );
    }
    const entries = members.map((member) => ({ ...member, ...fields }));
    return { description: { group, members: entries }, entries };
  });
  return {
    descriptions: expanded.map(({ description }) => description),
    entries: expanded.flatMap(({ entries }) => entries),
  };
};
