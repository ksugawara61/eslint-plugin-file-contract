import { spawnCli } from "../../../support/spawn.mjs";

/** Runs the CLI with --engine biome, which it does not support. */
export const runCliWithBiome = (project) =>
  spawnCli(project, ["--engine", "biome"]);
