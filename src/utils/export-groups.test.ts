import { describe, expect, it } from "vitest";
import { expandExports, resolveExportGroups } from "./export-groups.ts";

const KEYS = new Set(["kind", "name", "returnFunctions"]);

describe("resolveExportGroups", () => {
  it("returns no groups without settings", () => {
    expect(resolveExportGroups(undefined, KEYS)).toEqual({});
  });

  it("returns the groups in settings", () => {
    const exportGroups = {
      service: [{ kind: "function", name: "useService" }],
    };
    expect(
      resolveExportGroups({ "file-contract": { exportGroups } }, KEYS),
    ).toEqual(exportGroups);
  });

  it("throws when an entry has no valid kind", () => {
    expect(() =>
      resolveExportGroups(
        { "file-contract": { exportGroups: { service: [{ name: "use*" }] } } },
        KEYS,
      ),
    ).toThrow(
      'settings["file-contract"].exportGroups["service"] must be an array of export entries with a kind.',
    );
  });

  it("throws when an entry has an unknown key", () => {
    expect(() =>
      resolveExportGroups(
        {
          "file-contract": {
            exportGroups: { service: [{ group: "other", kind: "function" }] },
          },
        },
        KEYS,
      ),
    ).toThrow('settings["file-contract"].exportGroups["service"]');
  });
});

describe("expandExports", () => {
  it("replaces a group entry with its entries, with the group entry's fields over theirs", () => {
    const groups = {
      service: [
        { kind: "function" as const, name: "useService" },
        { kind: "type" as const, name: "Params" },
      ],
    };
    expect(
      expandExports(
        [
          { kind: "type", name: "Item" },
          { group: "service", name: "use*" },
        ],
        groups,
        "service.ts",
      ),
    ).toEqual({
      descriptions: [
        { kind: "type", name: "Item" },
        {
          group: "service",
          members: [
            { kind: "function", name: "use*" },
            { kind: "type", name: "use*" },
          ],
        },
      ],
      entries: [
        { kind: "type", name: "Item" },
        { kind: "function", name: "use*" },
        { kind: "type", name: "use*" },
      ],
    });
  });

  it("throws when a group is not defined", () => {
    expect(() =>
      expandExports([{ group: "service" }], {}, "service.ts"),
    ).toThrow(
      'service.ts: the export group "service" is not defined in settings["file-contract"].exportGroups.',
    );
  });
});
