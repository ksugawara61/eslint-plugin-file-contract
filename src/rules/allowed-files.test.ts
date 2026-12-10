import { runRuleTests } from "../test-utils/rule-tester.ts";
import { allowedFiles } from "./allowed-files.ts";

const options = [
  {
    allowed: ["**/index.tsx", "**/service.ts", "**/components/*.tsx"],
    scope: "src/features",
  },
];

runRuleTests("allowed-files", allowedFiles, {
  invalid: [
    {
      code: "export const schema = {};",
      errors: [
        {
          message:
            '"home/schema.ts" is not allowed in src/features. Allowed files: **/index.tsx, **/service.ts, **/components/*.tsx.',
        },
      ],
      filename: "/repo/apps/blog/mobile/src/features/home/schema.ts",
      name: "reports files not in the allowlist",
      options,
    },
    {
      code: "",
      errors: 1,
      filename: "/repo/src/features/home/graphqls/posts-query/index.ts",
      name: "also reports empty files",
      options,
    },
    {
      code: "export const Item = () => null;",
      errors: 1,
      filename: "/repo/src/features/home/components/item/index.ts",
      name: "* does not cross /",
      options,
    },
    {
      code: "export const helper = 1;",
      errors: 1,
      filename: "C:\\repo\\src\\features\\home\\helper.ts",
      name: "converts Windows path separators to a path relative to scope",
      options,
    },
  ],
  valid: [
    {
      code: "export const Home = () => null;",
      filename: "/repo/src/features/home/index.tsx",
      name: "does not report files matching the allowlist",
      options,
    },
    {
      code: "export const Item = () => null;",
      filename: "/repo/src/features/post-list/components/post-item.tsx",
      name: "does not report files matching a glob with *",
      options,
    },
    {
      code: "export const helper = 1;",
      filename: "/repo/src/libs/helper.ts",
      name: "does not report files outside scope",
      options,
    },
  ],
});
