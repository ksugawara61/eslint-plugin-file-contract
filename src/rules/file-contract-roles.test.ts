import { runRuleTests } from "../test-utils/rule-tester.ts";
import { fileContract } from "./file-contract.ts";

type Json = boolean | Json[] | number | string | { [key: string]: Json };

const settings: { "file-contract": { [key: string]: Json } } = {
  "file-contract": {
    importGroups: { "libs.auth": [{ from: "@/libs/auth" }] },
    roles: {
      service: {
        declarations: ["type"],
        exports: [{ kind: "function", name: "useService" }],
        imports: [{ from: "react" }, { group: "libs.auth" }],
      },
    },
  },
};

const contract: Json = {
  exports: [{ kind: "type", name: "Params" }],
  extends: "service",
  imports: [{ from: "./graphqls/*" }],
  role: "sub の service.ts",
};

runRuleTests("file-contract", fileContract, {
  invalid: [
    {
      code: 'import { fetcher } from "@/libs/fetcher";',
      errors: [
        {
          message:
            'sub の service.ts (extends service) cannot import "@/libs/fetcher". Allowed imports: react [service], libs.auth (@/libs/auth) [service], ./graphqls/*.',
        },
      ],
      name: "names the shared role and marks the imports that come from it",
      options: [contract],
      settings,
    },
    {
      code: 'import { fetcher } from "@/libs/fetcher";',
      errors: [
        {
          message:
            'sub の service.ts（service を継承） では "@/libs/fetcher" を import できません。import できるのは react［service］, libs.auth（@/libs/auth）［service］, ./graphqls/* です。',
        },
      ],
      name: "names the shared role in Japanese",
      options: [contract],
      settings: {
        "file-contract": { ...settings["file-contract"], locale: "ja" },
      },
    },
    {
      code: "export const fetchItems = () => [];",
      errors: [
        {
          message:
            "sub の service.ts (extends service) cannot export function fetchItems. Allowed exports: function useService [service], type Params.",
        },
      ],
      name: "marks the exports that come from the shared role",
      options: [contract],
      settings,
    },
    {
      code: "const value = 1;",
      errors: [
        {
          message:
            "sub の service.ts (extends service) cannot declare constant value. Allowed declarations: type.",
        },
      ],
      name: "applies the shared role's declarations",
      options: [contract],
      settings,
    },
  ],
  valid: [
    {
      code: [
        'import { useState } from "react";',
        'import { signIn } from "@/libs/auth";',
        'import { query } from "./graphqls/list";',
        "type Params = { id: string };",
      ].join("\n"),
      name: "allows the shared role's imports and the rule's own",
      options: [contract],
      settings,
    },
  ],
});
