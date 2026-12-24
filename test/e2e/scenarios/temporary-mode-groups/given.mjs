import {
  FIXTURE_VIOLATIONS,
  fixtureProject,
} from "../../support/fixture-project.mjs";

/** The fixture with groups.config.mjs, whose settings name the import groups. */
export const given = () =>
  fixtureProject({
    config: "groups.config.mjs",
    violations: FIXTURE_VIOLATIONS.map(([file, rule, message]) => [
      file,
      rule,
      message.replace(
        "Allowed imports: react.",
        "Allowed imports: react (react).",
      ),
    ]),
  });
