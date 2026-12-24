import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";

import { root } from "./fixture-project.mjs";

const spawn = (project, command, args) => {
  const result = spawnSync(command, args, {
    cwd: project.cwd,
    encoding: "utf8",
  });
  assert.equal(result.error, undefined);
  return { cwd: project.cwd, ...result };
};

/** Runs a CLI installed in node_modules/.bin in the project. */
export const spawnBin = (project, name, args) =>
  spawn(project, join(root, "node_modules/.bin", name), args);

/** Runs the built file-contract CLI (dist/cli.js) in the project. */
export const spawnCli = (project, args) =>
  spawn(project, process.execPath, [join(root, "dist/cli.js"), ...args]);
