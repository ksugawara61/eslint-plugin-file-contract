import { fixtureProject } from "../../support/fixture-project.mjs";

/** The fixture, asked for a config file that does not exist. */
export const given = () => fixtureProject({ config: "missing.mjs" });
