import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";

import { root } from "./fixture-project.mjs";

export const bin = (name) => join(root, "node_modules/.bin", name);

export const cli = join(root, "dist/cli.js");

export const spawn = (project, command, args) => {
  const result = spawnSync(command, args, {
    cwd: project.cwd,
    encoding: "utf8",
  });
  assert.equal(result.error, undefined);
  return result;
};
