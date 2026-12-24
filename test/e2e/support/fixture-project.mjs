import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");

const fixture = join(root, "test/e2e/fixture");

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
 * The project the steps lint: test/e2e/fixture, the temporary mode's config
 * file (the CLI's default when omitted) and what the lint is expected to report.
 */
export const fixtureProject = ({
  config,
  violations = FIXTURE_VIOLATIONS,
  violatingRules = [],
} = {}) => ({ cwd: fixture, config, violations, violatingRules });
