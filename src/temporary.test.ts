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
      {
        complexity: 10,
        files: ["src/**"],
        maxLines: { max: 300, skipBlankLines: true },
        maxLinesPerFunction: 80,
        maxParamProperties: { max: 5 },
        maxParams: 3,
        maxReturnProperties: {},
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
    [[{ files: ["src/**"] }], "config[0] needs a rule"],
    [
      [{ complexity: "10", files: ["src/**"] }],
      "complexity must be a number or an object",
    ],
    [
      [{ files: ["src/**"], maxParamProperties: 5 }],
      "maxParamProperties must be an object",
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

describe("toFlatConfig with size limits", () => {
  it("maps the limits to ESLint core rules and the plugin's rules", () => {
    const [, entry] = toFlatConfig(
      [
        {
          complexity: 10,
          files: ["src/**"],
          maxLines: { max: 300 },
          maxLinesPerFunction: 80,
          maxParamProperties: { max: 5 },
          maxParams: 3,
          maxReturnProperties: { locale: "ja" },
        },
      ],
      { parser: {}, plugin: {} },
    );
    expect(entry).toEqual({
      files: ["src/**"],
      rules: {
        complexity: ["error", 10],
        "file-contract/max-param-properties": ["error", { max: 5 }],
        "file-contract/max-return-properties": ["error", { locale: "ja" }],
        "max-lines": ["error", { max: 300 }],
        "max-lines-per-function": ["error", 80],
        "max-params": ["error", 3],
      },
    });
  });
});
