import type { FileContractOptions } from "../rules/file-contract.ts";
import { isObject } from "./settings-groups.ts";

/** A contract shared through `settings["file-contract"].roles`, which a rule extends by name. */
export type RoleContract = Omit<
  FileContractOptions,
  "extends" | "locale" | "role"
>;

/** Named contracts, shared by every `file-contract` rule through settings. */
export type Roles = Record<string, RoleContract>;

const ROLE_CONTRACT_KEYS: readonly string[] = [
  "cognitiveComplexity",
  "declarations",
  "defaultExport",
  "exports",
  "imports",
  "maxLines",
  "maxLinesPerFunction",
  "sideEffects",
];

const LIST_KEYS = [
  "declarations",
  "exports",
  "imports",
  "sideEffects",
] as const;

/**
 * Reads `settings["file-contract"].roles`.
 * Throws when it is not an object of contracts, or when a contract has `extends`, `role` or another unknown key.
 */
export const resolveRoles = (settings: unknown): Roles => {
  const shared = isObject(settings) ? settings["file-contract"] : undefined;
  const roles = isObject(shared) ? shared.roles : undefined;
  if (roles === undefined) return {};
  if (!isObject(roles)) {
    throw new TypeError(
      'settings["file-contract"].roles must be an object of contracts.',
    );
  }
  for (const [name, contract] of Object.entries(roles)) {
    if (!isObject(contract)) {
      throw new TypeError(
        `settings["file-contract"].roles["${name}"] must be a contract object.`,
      );
    }
    const unknown = Object.keys(contract).filter(
      (key) => !ROLE_CONTRACT_KEYS.includes(key),
    );
    if (unknown.length > 0) {
      throw new TypeError(
        `settings["file-contract"].roles["${name}"] cannot have ${unknown.join(", ")}. A shared role cannot extend another role. Allowed keys: ${ROLE_CONTRACT_KEYS.join(", ")}.`,
      );
    }
  }
  return roles as Roles;
};

/**
 * Merges the shared role that `options.extends` names into the options.
 * `imports`, `exports`, `declarations` and `sideEffects` are the role's followed by the options' own.
 * The other keys are the options' own when given, otherwise the role's.
 * Throws when the role is not in `roles`.
 */
export const applyRole = (
  options: FileContractOptions,
  roles: Roles,
): FileContractOptions => {
  if (options.extends === undefined) return options;
  const base = roles[options.extends];
  if (!base) {
    throw new Error(
      `${options.role}: the role "${options.extends}" is not defined in settings["file-contract"].roles.`,
    );
  }
  const lists = Object.fromEntries(
    LIST_KEYS.flatMap((key) => {
      const merged = [...(base[key] ?? []), ...(options[key] ?? [])];
      return merged.length > 0 || key in base || key in options
        ? [[key, merged]]
        : [];
    }),
  );
  return { ...base, ...options, ...lists };
};

/** How many of the merged imports and exports come first from the shared role, for messages. */
export type Inherited = { exports: number; imports: number; role: string };

/** The shared role that `options.extends` names, and how many of its imports and exports the merged options start with. */
export const inheritedOf = (
  options: FileContractOptions,
  roles: Roles,
): Inherited | undefined => {
  if (options.extends === undefined) return undefined;
  const base = roles[options.extends];
  return {
    exports: base?.exports?.length ?? 0,
    imports: base?.imports?.length ?? 0,
    role: options.extends,
  };
};
