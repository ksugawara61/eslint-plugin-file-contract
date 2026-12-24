import { fixtureProject } from "../../support/fixture-project.mjs";

/** The fixture with locale.config.mjs, whose settings switch the messages to Japanese. */
export const given = () =>
  fixtureProject({
    config: "locale.config.mjs",
    violations: [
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
    ],
  });
