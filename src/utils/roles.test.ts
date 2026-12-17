import { describe, expect, it } from "vitest";
import { applyRole, resolveRoles } from "./roles.ts";

const settingsOf = (roles: unknown) => ({ "file-contract": { roles } });

describe("resolveRoles", () => {
  it("returns no roles when settings have none", () => {
    expect(resolveRoles(undefined)).toEqual({});
  });

  it("returns the roles as written", () => {
    const roles = { service: { imports: [{ from: "react" }] } };
    expect(resolveRoles(settingsOf(roles))).toEqual(roles);
  });

  it("throws when roles is not an object", () => {
    expect(() => resolveRoles(settingsOf([]))).toThrow(
      'settings["file-contract"].roles must be an object of contracts.',
    );
  });

  it("throws when a role extends another role", () => {
    expect(() =>
      resolveRoles(settingsOf({ sub: { extends: "service" } })),
    ).toThrow(
      'settings["file-contract"].roles["sub"] cannot have extends. A shared role cannot extend another role.',
    );
  });
});

describe("applyRole", () => {
  const roles = {
    service: {
      declarations: ["type" as const],
      exports: [{ group: "service" }],
      imports: [{ from: "react" }],
      maxLines: 200,
    },
  };

  it("returns the options as written without extends", () => {
    const options = { imports: [{ from: "zod" }], role: "schema.ts" };
    expect(applyRole(options, roles)).toBe(options);
  });

  it("puts the role's lists before the options' own and keeps its other keys", () => {
    expect(
      applyRole(
        {
          extends: "service",
          imports: [{ from: "./graphqls/*" }],
          role: "sub の service.ts",
        },
        roles,
      ),
    ).toEqual({
      declarations: ["type"],
      exports: [{ group: "service" }],
      extends: "service",
      imports: [{ from: "react" }, { from: "./graphqls/*" }],
      maxLines: 200,
      role: "sub の service.ts",
    });
  });

  it("lets the options' own keys win over the role's", () => {
    expect(
      applyRole({ extends: "service", maxLines: 100, role: "a" }, roles),
    ).toMatchObject({ maxLines: 100 });
  });

  it("throws when the role is not defined", () => {
    expect(() => applyRole({ extends: "missing", role: "a" }, roles)).toThrow(
      'a: the role "missing" is not defined in settings["file-contract"].roles.',
    );
  });
});
