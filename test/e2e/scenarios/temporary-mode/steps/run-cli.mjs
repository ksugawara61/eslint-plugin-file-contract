import { spawnCli } from "../../../support/spawn.mjs";

/** Runs the CLI with its default config, and with --engine only when engine is given. */
export const runCli = (project, engine) =>
  spawnCli(project, [
    ...(engine === undefined ? [] : ["--engine", engine]),
    "--format",
    "json",
  ]);
