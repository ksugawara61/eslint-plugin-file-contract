import * as ts from "typescript";
import { describe, expect, it } from "vitest";
import { pickTypeScript } from "./ts-module.ts";

const typescript7 = { version: "7.0.2" };

const requireFrom =
  (modules: Record<string, unknown>) =>
  (name: string): unknown => {
    if (name in modules) return modules[name];
    throw new Error(`Cannot find module '${name}'`);
  };

describe("pickTypeScript", () => {
  it("uses typescript when it has the compiler API", () => {
    expect(pickTypeScript(requireFrom({ typescript: ts }))).toBe(ts);
  });

  it("prefers typescript over @typescript/typescript6", () => {
    const typescript6 = { ...ts };
    expect(
      pickTypeScript(
        requireFrom({ "@typescript/typescript6": typescript6, typescript: ts }),
      ),
    ).toBe(ts);
  });

  it("falls back to @typescript/typescript6 with TypeScript 7", () => {
    expect(
      pickTypeScript(
        requireFrom({
          "@typescript/typescript6": ts,
          typescript: typescript7,
        }),
      ),
    ).toBe(ts);
  });

  it("uses @typescript/typescript6 without typescript", () => {
    expect(pickTypeScript(requireFrom({ "@typescript/typescript6": ts }))).toBe(
      ts,
    );
  });

  it("names TypeScript 7 and the fallback package when neither has the API", () => {
    expect(() =>
      pickTypeScript(requireFrom({ typescript: typescript7 })),
    ).toThrow(
      /@typescript\/typescript6.*Found typescript 7\.0\.2, which has no compiler API\./s,
    );
  });

  it("asks to install typescript when nothing is installed", () => {
    expect(() => pickTypeScript(requireFrom({}))).toThrow(
      /Install `typescript` 5\.x or 6\.x/,
    );
  });
});
