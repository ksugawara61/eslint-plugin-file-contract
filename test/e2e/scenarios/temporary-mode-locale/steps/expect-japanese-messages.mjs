import assert from "node:assert/strict";

import { reportsOf } from "../../../support/reports.mjs";

const JAPANESE_VIOLATIONS = [
  [
    "src/features/menu/helper.ts",
    "allowed-files",
    'src/features に "menu/helper.ts" は置けません。置けるのは */index.tsx, */service.ts だけです。',
  ],
  [
    "src/features/menu/index.tsx",
    "file-contract",
    "feature index.tsx では関数 Menu の props の関数 close（service.ts で宣言） の名前を on* にしてください。",
  ],
  [
    "src/features/menu/service.ts",
    "file-contract",
    'feature service.ts では "swr" を import できません。import できるのは react です。',
  ],
];

/** Every rule reports the fixture's violations in Japanese; the CLI exits with 1. */
export const expectJapaneseMessages = (run, engine) => {
  assert.deepEqual(reportsOf(run, engine), JAPANESE_VIOLATIONS);
  assert.equal(run.status, 1);
};
