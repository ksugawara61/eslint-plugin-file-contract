import { describe, expect, it } from "vitest";
import { toFlatConfig, validateTemporaryConfig } from "./temporary.ts";

describe("validateTemporaryConfig", () => {
  it("accepts rule entries and ignore-only entries", () => {
    const config = [
      { ignores: ["dist/**"] },
      {
        allowedFiles: { allowed: ["*/index.ts"], scope: "src/features" },
        files: ["src/features/**"],
      },
      { fileContract: { role: "service" }, files: ["src/*/service.ts"] },
      {
        files: ["src/components/**"],
        filesPerDirectory: { groups: [{ files: ["*.tsx"], max: 1 }] },
      },
    ];
    expect(validateTemporaryConfig(config)).toBe(config);
  });

  it.each([
    [{}, "The config must be an array"],
    [[null], "config[0] must be an object"],
    [[{ files: ["a"], rules: {} }], 'unknown key "rules"'],
    [[{ files: "src/**", fileContract: { role: "r" } }], "files must be"],
    [[{ fileContract: { role: "r" } }], "config[0] needs files"],
    [
      [{ files: ["src/**"] }],
      "needs fileContract, allowedFiles or filesPerDirectory",
    ],
    [
      [{ allowedFiles: [], files: ["src/**"] }],
      "allowedFiles must be an object",
    ],
  ])("rejects %j", (config, message) => {
    expect(() => validateTemporaryConfig(config)).toThrow(message);
  });
});

describe("toFlatConfig", () => {
  it("registers the plugin and parser, and maps each entry to the rules", () => {
    const parser = { parseForESLint: () => null };
    const plugin = { rules: {} };
    const flat = toFlatConfig(
      [
        { ignores: ["dist/**"] },
        {
          allowedFiles: { allowed: ["*"], scope: "src" },
          fileContract: { role: "r" },
          files: ["src/**"],
          filesPerDirectory: { groups: [{ files: ["*.tsx"], max: 1 }] },
          ignores: ["src/**/*.test.ts"],
        },
      ],
      { parser, plugin },
    );
    expect(flat[0]).toMatchObject({
      languageOptions: { parser },
      plugins: { "file-contract": plugin },
    });
    expect(flat.slice(1)).toEqual([
      { ignores: ["dist/**"] },
      {
        files: ["src/**"],
        ignores: ["src/**/*.test.ts"],
        rules: {
          "file-contract/allowed-files": [
            "error",
            { allowed: ["*"], scope: "src" },
          ],
          "file-contract/file-contract": ["error", { role: "r" }],
          "file-contract/files-per-directory": [
            "error",
            { groups: [{ files: ["*.tsx"], max: 1 }] },
          ],
        },
      },
    ]);
  });
});
