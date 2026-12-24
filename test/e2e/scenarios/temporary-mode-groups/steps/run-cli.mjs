import { spawnCli } from "../../../support/spawn.mjs";

/** Runs the CLI with the project's config file, and with --engine only when engine is given. */
export const runCli = (project, engine) =>
  spawnCli(project, [
    ...(engine === undefined ? [] : ["--engine", engine]),
    "--config",
    project.config,
    "--format",
    "json",
  ]);
