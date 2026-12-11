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
