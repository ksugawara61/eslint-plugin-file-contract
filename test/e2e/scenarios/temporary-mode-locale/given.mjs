import { fixtureProject } from "../../support/fixture-project.mjs";

/** The fixture with locale.config.mjs, whose settings switch the messages to Japanese. */
export const given = () => fixtureProject({ config: "locale.config.mjs" });
