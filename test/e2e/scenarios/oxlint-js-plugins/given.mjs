import { fixtureProject } from "../../support/fixture-project.mjs";

/** The fixture with .oxlintrc.json, which loads dist/ through jsPlugins. */
export const given = () => fixtureProject();
