import { spawnBin } from "../../../support/spawn.mjs";

/** Runs oxlint, which reads .oxlintrc.json and loads the built plugin. */
export const lintWithOxlint = (project) =>
  spawnBin(project, "oxlint", ["--format", "json"]);
