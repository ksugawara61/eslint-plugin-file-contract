import { describe, expect, it } from "vitest";
import { globToRegExp } from "./glob.ts";

const matches = (glob: string, path: string) => globToRegExp(glob).test(path);

describe("globToRegExp", () => {
  it("does not cross / with *, and does with **", () => {
    expect(matches("*/index.tsx", "home/index.tsx")).toBe(true);
    expect(matches("*/index.tsx", "home/parts/index.tsx")).toBe(false);
    expect(matches("**/index.tsx", "home/parts/index.tsx")).toBe(true);
  });

  it("does not match names starting with . with a leading *", () => {
    expect(matches("*/index.tsx", ".hidden/index.tsx")).toBe(false);
    expect(matches("../*", "../a")).toBe(true);
  });

  it("repeats a pattern zero or more times with *(pattern)", () => {
    const glob = "*/*(features/*/)index.tsx";
    expect(matches(glob, "home/index.tsx")).toBe(true);
    expect(matches(glob, "home/features/list/index.tsx")).toBe(true);
    expect(
      matches(glob, "home/features/list/features/item/features/a/index.tsx"),
    ).toBe(true);
    expect(matches(glob, "home/components/index.tsx")).toBe(false);
    expect(matches(glob, "home/features/index.tsx")).toBe(false);
  });

  it("repeats a pattern one or more times with +(pattern)", () => {
    const glob = "*/+(features/*/)index.tsx";
    expect(matches(glob, "home/index.tsx")).toBe(false);
    expect(matches(glob, "home/features/list/index.tsx")).toBe(true);
    expect(matches(glob, "home/features/list/features/item/index.tsx")).toBe(
      true,
    );
  });

  it("takes alternatives separated by | in a repeated pattern", () => {
    const glob = "*/*(features/*/|widgets/*/)index.tsx";
    expect(matches(glob, "home/widgets/a/features/b/index.tsx")).toBe(true);
    expect(matches(glob, "home/parts/a/index.tsx")).toBe(false);
  });

  it("keeps the leading * rule inside a repeated pattern", () => {
    expect(
      matches("*/*(features/*/)index.tsx", "home/features/.x/index.tsx"),
    ).toBe(false);
  });

  it("treats a ( without a leading * or + as a literal", () => {
    expect(matches("app/(tabs)/*.tsx", "app/(tabs)/home.tsx")).toBe(true);
    expect(matches("app/(tabs)/*.tsx", "app/tabs/home.tsx")).toBe(false);
  });
});

describe("globToRegExp character classes", () => {
  it("matches one character of a range with [a-z]", () => {
    expect(matches("on[A-Z]*", "onPress")).toBe(true);
    expect(matches("on[A-Z]*", "once")).toBe(false);
    expect(matches("on[A-Z]*", "on")).toBe(false);
    expect(matches("[a-z]*", "useItem")).toBe(true);
    expect(matches("[a-z]*", "Item")).toBe(false);
  });

  it("takes several characters and ranges in one class", () => {
    expect(matches("v[0-9a-f_]", "v7")).toBe(true);
    expect(matches("v[0-9a-f_]", "v_")).toBe(true);
    expect(matches("v[0-9a-f_]", "vg")).toBe(false);
    expect(matches("a[-x]", "a-")).toBe(true);
  });

  it("negates a class with ! or ^", () => {
    expect(matches("[!A-Z]*", "item")).toBe(true);
    expect(matches("[!A-Z]*", "Item")).toBe(false);
    expect(matches("[^A-Z]*", "Item")).toBe(false);
  });

  it("does not match / with a class", () => {
    expect(matches("a[!x]b", "a/b")).toBe(false);
    expect(matches("a[/]b", "a[/]b")).toBe(true);
  });

  it("does not match a leading . with a negated class", () => {
    expect(matches("src/[!_]*.ts", "src/.env.ts")).toBe(false);
    expect(matches("src/[!_]*.ts", "src/_private.ts")).toBe(false);
    expect(matches("src/[!_]*.ts", "src/index.ts")).toBe(true);
  });

  it("works inside a repeated pattern", () => {
    const glob = "*/*(features/[a-z]*/)index.tsx";
    expect(matches(glob, "home/features/list/index.tsx")).toBe(true);
    expect(matches(glob, "home/features/List/index.tsx")).toBe(false);
  });

  it("treats a [ without a closing ] as a literal", () => {
    expect(matches("a[b", "a[b")).toBe(true);
    expect(matches("[]", "[]")).toBe(true);
  });

  it("makes the next character literal with \\", () => {
    expect(matches(String.raw`app/\[id\].tsx`, "app/[id].tsx")).toBe(true);
    expect(matches(String.raw`app/\[id\].tsx`, "app/i.tsx")).toBe(false);
    expect(matches(String.raw`\*.ts`, "*.ts")).toBe(true);
    expect(matches(String.raw`\*.ts`, "a.ts")).toBe(false);
  });
});
