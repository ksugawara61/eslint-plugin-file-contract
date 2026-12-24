import { bin, spawn } from "../support/spawn.mjs";

/** Lints the project with ESLint, which loads the built plugin through flat config. */
export const runEslint = (project) => ({
  engine: "eslint",
  cwd: project.cwd,
  ...spawn(project, bin("eslint"), ["--format", "json", "."]),
});
