import { describe, expect, it } from "vitest";
import {
  toFlatConfig,
  toOxlintConfig,
  validateTemporaryConfig,
} from "./temporary.ts";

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

  it("accepts a settings-only entry", () => {
    const config = [
      { settings: { "file-contract": { locale: "ja" } } },
      { fileContract: { role: "service" }, files: ["src/*/service.ts"] },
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
    [[{ settings: "ja" }], "config[0].settings must be an object"],
    [
      [{ files: ["src/**"], settings: { "file-contract": { locale: "ja" } } }],
      "config[0] has settings with other keys",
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

describe("toFlatConfig with settings", () => {
  it("maps a settings entry to a flat config entry without files, so it applies to every file", () => {
    const flat = toFlatConfig(
      [
        { settings: { "file-contract": { locale: "ja" } } },
        { files: ["src/**"], maxParams: 3 },
      ],
      { parser: {}, plugin: {} },
    );
    expect(flat.slice(1)).toEqual([
      { settings: { "file-contract": { locale: "ja" } } },
      { files: ["src/**"], rules: { "max-params": ["error", 3] } },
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

describe("toOxlintConfig", () => {
  const options = { cwd: "/project", pluginPath: "/plugin/index.js" };

  it("turns on only the configured rules, with globs anchored to cwd", () => {
    expect(
      toOxlintConfig(
        [
          { ignores: ["dist/**", "!dist/keep.ts"] },
          {
            complexity: 10,
            files: ["src/**", "/abs/**"],
            maxParamProperties: { max: 5 },
          },
        ],
        options,
      ),
    ).toEqual({
      categories: {
        correctness: "off",
        nursery: "off",
        pedantic: "off",
        perf: "off",
        restriction: "off",
        style: "off",
        suspicious: "off",
      },
      ignorePatterns: ["/project/dist/**", "!/project/dist/keep.ts"],
      jsPlugins: ["/plugin/index.js"],
      overrides: [
        {
          files: ["/project/src/**", "/abs/**"],
          rules: {
            complexity: ["error", 10],
            "file-contract/max-param-properties": ["error", { max: 5 }],
          },
        },
      ],
      plugins: [],
    });
  });

  it("anchors globs to a Windows cwd with forward slashes", () => {
    const config = toOxlintConfig([{ files: ["src/**"], maxParams: 3 }], {
      ...options,
      cwd: "C:\\project\\",
    });
    expect(config.overrides).toEqual([
      { files: ["C:/project/src/**"], rules: { "max-params": ["error", 3] } },
    ]);
  });

  it("merges the settings entries into the top-level settings, later values winning", () => {
    const config = toOxlintConfig(
      [
        { settings: { "file-contract": { locale: "en" }, other: { a: 1 } } },
        { files: ["src/**"], maxParams: 3 },
        { settings: { "file-contract": { locale: "ja" }, other: { b: 2 } } },
      ],
      options,
    );
    expect(config.settings).toEqual({
      "file-contract": { locale: "ja" },
      other: { a: 1, b: 2 },
    });
    expect(config.overrides).toEqual([
      { files: ["/project/src/**"], rules: { "max-params": ["error", 3] } },
    ]);
  });

  it("leaves out settings when no entry has them", () => {
    expect(
      toOxlintConfig([{ files: ["src/**"], maxParams: 3 }], options),
    ).not.toHaveProperty("settings");
  });

  it("rejects an entry with both rules and ignores", () => {
    expect(() =>
      toOxlintConfig(
        [{ files: ["src/**"], ignores: ["src/x.ts"], maxParams: 3 }],
        options,
      ),
    ).toThrow("config[0] has both rules and ignores");
  });
});
