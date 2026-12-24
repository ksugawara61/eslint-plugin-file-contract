import { fixtureProject } from "../../support/fixture-project.mjs";

/** The fixture with limits.config.mjs, whose limits service.ts breaks one by one. */
export const given = () =>
  fixtureProject({
    config: "limits.config.mjs",
    violatingRules: [
      "complexity",
      "max-lines",
      "max-lines-per-function",
      "max-param-properties",
      "max-params",
      "max-return-properties",
    ].map((rule) => `src/features/menu/service.ts ${rule}`),
  });
