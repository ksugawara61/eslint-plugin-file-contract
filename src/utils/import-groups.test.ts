import { describe, expect, it } from "vitest";
import { expandImports, resolveImportGroups } from "./import-groups.ts";

describe("resolveImportGroups", () => {
  it("returns no groups without settings", () => {
    expect(resolveImportGroups(undefined)).toEqual({});
    expect(resolveImportGroups({ "file-contract": { locale: "ja" } })).toEqual(
      {},
    );
  });

  it("returns the groups in settings", () => {
    const importGroups = { ui: [{ from: "@curio/ui", names: ["use*"] }] };
    expect(resolveImportGroups({ "file-contract": { importGroups } })).toEqual(
      importGroups,
    );
  });

  it("throws when importGroups is not an object", () => {
    expect(() =>
      resolveImportGroups({ "file-contract": { importGroups: [] } }),
    ).toThrow('settings["file-contract"].importGroups must be an object');
  });

  it("throws when a group has an entry without from", () => {
    expect(() =>
      resolveImportGroups({
        "file-contract": { importGroups: { ui: [{ group: "other" }] } },
      }),
    ).toThrow('settings["file-contract"].importGroups["ui"] must be an array');
  });
});

describe("expandImports", () => {
  it("keeps from entries and replaces a group entry with its modules", () => {
    const groups = {
      shared: [
        { from: "@/shared/*" },
        { from: "@/common/*", not: ["@/common/x"] },
      ],
    };
    expect(
      expandImports(
        [
          { from: "react" },
          { group: "shared", not: ["@/shared/y"], typeOnly: true },
        ],
        groups,
        "service.ts",
      ),
    ).toEqual({
      descriptions: [
        { from: "react" },
        {
          group: "shared",
          members: groups.shared,
          not: ["@/shared/y"],
          typeOnly: true,
        },
      ],
      entries: [
        { from: "react" },
        { from: "@/shared/*", not: ["@/shared/y"], typeOnly: true },
        {
          from: "@/common/*",
          not: ["@/common/x", "@/shared/y"],
          typeOnly: true,
        },
      ],
    });
  });

  it("throws when a group is not defined", () => {
    expect(() => expandImports([{ group: "ui" }], {}, "service.ts")).toThrow(
      'service.ts: the import group "ui" is not defined in settings["file-contract"].importGroups.',
    );
  });
});
