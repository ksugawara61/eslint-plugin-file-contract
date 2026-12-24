import { bin, spawn } from "../support/spawn.mjs";

/** Lints the project with oxlint, which loads the built plugin through jsPlugins. */
export const runOxlint = (project) => ({
  engine: "oxlint",
  cwd: project.cwd,
  ...spawn(project, bin("oxlint"), ["--format", "json"]),
});
