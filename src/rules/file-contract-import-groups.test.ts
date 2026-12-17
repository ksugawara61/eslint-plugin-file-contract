import { runRuleTests } from "../test-utils/rule-tester.ts";
import { fileContract } from "./file-contract.ts";

const settings = {
  "file-contract": {
    importGroups: {
      "own.schema": [{ from: "./schema" }],
      "shared.ui": [
        { from: "@/shared/features/*" },
        { from: "@/shared/components/*" },
      ],
      ui: [{ from: "@curio/ui" }],
    },
  },
};

type Json = boolean | Json[] | number | string | { [key: string]: Json };

const contract: Json = {
  imports: [
    { group: "shared.ui" },
    { group: "ui", names: ["use*"] },
    { group: "own.schema", typeOnly: true },
    { from: "react" },
  ],
  role: "service.ts",
};

runRuleTests("file-contract", fileContract, {
  invalid: [
    {
      code: 'import { fetcher } from "@/libs/fetcher";',
      errors: [
        {
          message:
            'service.ts cannot import "@/libs/fetcher". Allowed imports: shared.ui (@/shared/features/*, @/shared/components/*), ui (@curio/ui) (values use* only), own.schema (./schema) (types only), react.',
        },
      ],
      name: "lists a group by its name and modules",
      options: [contract],
      settings,
    },
    {
      code: 'import { fetcher } from "@/libs/fetcher";',
      errors: [
        {
          message:
            'service.ts では "@/libs/fetcher" を import できません。import できるのは shared.ui（@/shared/features/*, @/shared/components/*）, ui（@curio/ui）（値は use* のみ）, own.schema（./schema）（型のみ）, react です。',
        },
      ],
      name: "lists a group by its name in Japanese",
      options: [contract],
      settings: {
        "file-contract": { ...settings["file-contract"], locale: "ja" },
      },
    },
    {
      code: 'import { Button } from "@curio/ui";',
      errors: [
        {
          message:
            'service.ts cannot import Button from "@curio/ui". Allowed value imports: use*.',
        },
      ],
      name: "applies names of a group entry to its modules",
      options: [contract],
      settings,
    },
    {
      code: 'import { schema } from "./schema";',
      errors: [
        {
          message:
            'service.ts can only import types from "./schema". Use `import type`.',
        },
      ],
      name: "applies typeOnly of a group entry to its modules",
      options: [contract],
      settings,
    },
    {
      code: 'import { Item } from "@/shared/features/list/item";',
      errors: [
        {
          message:
            'service.ts cannot import "@/shared/features/list/item". Allowed imports: shared.ui (@/shared/features/*, @/shared/components/*), ui (@curio/ui) (values use* only), own.schema (./schema) (types only), react.',
        },
      ],
      name: "keeps the globs of a group as they are",
      options: [contract],
      settings,
    },
    {
      code: 'import { Card } from "@/shared/components/card";',
      errors: [
        {
          message:
            'service.ts cannot import "@/shared/components/card". Allowed imports: shared.ui (@/shared/features/*, @/shared/components/*) (except @/shared/components/*).',
        },
      ],
      name: "adds not of a group entry to its modules",
      options: [
        {
          imports: [{ group: "shared.ui", not: ["@/shared/components/*"] }],
          role: "service.ts",
        },
      ],
      settings,
    },
  ],
  valid: [
    {
      code: [
        'import { List } from "@/shared/features/list";',
        'import { Card } from "@/shared/components/card";',
        'import { useTheme } from "@curio/ui";',
        'import type { FormValues } from "./schema";',
        'import { useState } from "react";',
      ].join("\n"),
      name: "allows the modules of each group",
      options: [contract],
      settings,
    },
  ],
});
