import { spawnCli } from "../../../support/spawn.mjs";

/** Runs the CLI with the project's config file. */
export const runCli = (project) =>
  spawnCli(project, ["--config", project.config]);
