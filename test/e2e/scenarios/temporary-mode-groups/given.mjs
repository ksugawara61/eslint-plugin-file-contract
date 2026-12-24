import { fixtureProject } from "../../support/fixture-project.mjs";

/** The fixture with groups.config.mjs, whose settings name the import groups. */
export const given = () => fixtureProject({ config: "groups.config.mjs" });
