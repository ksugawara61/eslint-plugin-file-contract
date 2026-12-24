import { test } from "node:test";

import { given } from "./given.mjs";
import { expectUnknownEngine } from "./steps/expect-unknown-engine.mjs";
import { runCliWithBiome } from "./steps/run-cli-with-biome.mjs";

test("the temporary mode exits with 2 on an unknown engine", () => {
  const run = runCliWithBiome(given());
  expectUnknownEngine(run);
});
