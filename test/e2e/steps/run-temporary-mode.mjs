import { cli, spawn } from "../support/spawn.mjs";

/**
 * Lints the project with the file-contract CLI. Without engine the CLI's
 * default (ESLint) runs, and without project.config its default config file.
 */
export const runTemporaryMode = (project, { engine } = {}) => ({
  engine: engine ?? "eslint",
  cwd: project.cwd,
  ...spawn(project, process.execPath, [
    cli,
    ...(engine === undefined ? [] : ["--engine", engine]),
    ...(project.config === undefined ? [] : ["--config", project.config]),
    "--format",
    "json",
  ]),
});
