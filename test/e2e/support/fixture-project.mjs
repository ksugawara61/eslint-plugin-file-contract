import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");

/** The reports every engine gives for test/e2e/fixture with its default configs. */
export const FIXTURE_VIOLATIONS = [
  [
    "src/features/menu/helper.ts",
    "allowed-files",
    '"menu/helper.ts" is not allowed in src/features. Allowed files: */index.tsx, */service.ts.',
  ],
  [
    "src/features/menu/index.tsx",
    "file-contract",
    "In feature index.tsx, the function prop close (declared in service.ts) of function Menu must be named on*.",
  ],
  [
    "src/features/menu/service.ts",
    "file-contract",
    'feature service.ts cannot import "swr". Allowed imports: react.',
  ],
];

/**
 * test/e2e/fixture, and the config file the temporary mode reads
 * (the CLI's default, file-contract.config.mjs, when omitted).
 */
export const fixtureProject = ({ config } = {}) => ({
  cwd: join(root, "test/e2e/fixture"),
  config,
});
