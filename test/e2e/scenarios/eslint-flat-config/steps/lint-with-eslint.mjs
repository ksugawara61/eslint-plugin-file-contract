import { spawnBin } from "../../../support/spawn.mjs";

/** Runs ESLint, which reads eslint.config.mjs and loads the built plugin. */
export const lintWithEslint = (project) =>
  spawnBin(project, "eslint", ["--format", "json", "."]);
