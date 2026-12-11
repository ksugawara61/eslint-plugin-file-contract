import { runRuleTests } from "../test-utils/rule-tester.ts";
import { allowedFiles } from "./allowed-files.ts";
import { fileContract } from "./file-contract.ts";

type Json = boolean | Json[] | number | string | { [key: string]: Json };

const contract: Json = {
  declarations: ["function", "type"],
  exports: [{ kind: "function", name: "use*" }, { kind: "type" }],
  imports: [{ from: "react" }, { from: "./graphqls/*", typeOnly: true }],
  locale: "ja",
  role: "service.ts",
};

runRuleTests("file-contract", fileContract, {
  invalid: [
    {
      code: 'import useSWR from "swr";',
      errors: [
        {
          message:
            'service.ts では "swr" を import できません。import できるのは react, ./graphqls/*（型のみ） です。',
        },
      ],
      name: "reports in Japanese with locale ja",
      options: [contract],
    },
    {
      code: "export const handleFoo = () => {};",
      errors: [
        {
          message:
            "service.ts では関数 handleFoo を export できません。export できるのは 関数 use*, 型 です。",
        },
      ],
      name: "describes allowed exports in Japanese with locale ja",
      options: [contract],
    },
    {
      code: "const LIMIT = 10;",
      errors: [
        {
          message:
            "service.ts では定数 LIMIT を宣言できません。宣言できるのは 関数, 型 です。",
        },
      ],
      name: "describes allowed declarations in Japanese with locale ja",
      options: [contract],
    },
  ],
  valid: [],
});

runRuleTests("allowed-files", allowedFiles, {
  invalid: [
    {
      code: "export {};",
      errors: [
        {
          message:
            'src/features に "home/schema.ts" は置けません。置けるのは **/index.tsx だけです。',
        },
      ],
      filename: "/project/src/features/home/schema.ts",
      name: "reports in Japanese with locale ja",
      options: [
        { allowed: ["**/index.tsx"], locale: "ja", scope: "src/features" },
      ],
    },
    {
      code: "export {};",
      errors: [
        {
          message:
            'src/features に "home/schema.ts" は置けません。置けるのは **/index.tsx だけです。',
        },
      ],
      filename: "/project/src/features/home/schema.ts",
      name: "reports in Japanese with the shared locale in settings",
      options: [{ allowed: ["**/index.tsx"], scope: "src/features" }],
      settings: { "file-contract": { locale: "ja" } },
    },
    {
      code: "export {};",
      errors: [
        {
          message:
            '"home/schema.ts" is not allowed in src/features. Allowed files: **/index.tsx.',
        },
      ],
      filename: "/project/src/features/home/schema.ts",
      name: "prefers the locale option over the shared locale in settings",
      options: [
        { allowed: ["**/index.tsx"], locale: "en", scope: "src/features" },
      ],
      settings: { "file-contract": { locale: "ja" } },
    },
  ],
  valid: [],
});
