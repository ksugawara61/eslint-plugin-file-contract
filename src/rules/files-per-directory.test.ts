import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runRuleTests } from "../test-utils/rule-tester.ts";
import { filesPerDirectory } from "./files-per-directory.ts";

const root = mkdtempSync(join(tmpdir(), "files-per-directory-"));

/** Creates a directory holding the given files and returns its path. */
const directory = (name: string, files: string[]) => {
  const path = join(root, name);
  mkdirSync(path, { recursive: true });
  for (const file of files) writeFileSync(join(path, file), "");
  return path;
};

const single = directory("single", [
  "Button.tsx",
  "Button.stories.tsx",
  "Button.test.tsx",
  "Button.test.ts",
  "hooks.ts",
  "utils.ts",
]);
const twoViews = directory("two-views", ["Button.tsx", "Icon.tsx"]);
const twoStories = directory("two-stories", [
  "Button.tsx",
  "Button.stories.tsx",
  "Icon.stories.tsx",
]);
mkdirSync(join(single, "Nested.tsx"));
directory("single/child", ["Child.tsx"]);

const groups: { [key: string]: number | string[] }[] = [
  { files: ["*.test.tsx"] },
  { files: ["*.stories.tsx"], max: 1 },
  { files: ["*.tsx"], max: 1 },
];
const options = [{ groups }];

runRuleTests("files-per-directory", filesPerDirectory, {
  invalid: [
    {
      code: "export const Button = () => null;",
      errors: [
        {
          message:
            "A directory may hold at most 1 file matching *.tsx, but this one holds 2: Button.tsx, Icon.tsx.",
        },
      ],
      filename: join(twoViews, "Button.tsx"),
      name: "reports a second file of a group",
      options,
    },
    {
      code: "export const Icon = () => null;",
      errors: 1,
      filename: join(twoViews, "Icon.tsx"),
      name: "reports every file of the group, not only the later ones",
      options,
    },
    {
      code: "export default {};",
      errors: [
        {
          message:
            "A directory may hold at most 1 file matching *.stories.tsx, but this one holds 2: Button.stories.tsx, Icon.stories.tsx.",
        },
      ],
      filename: join(twoStories, "Icon.stories.tsx"),
      name: "limits stories in their own group",
      options,
    },
    {
      code: "export default {};",
      errors: [
        {
          message:
            "1 つのディレクトリに置ける *.stories.tsx は 1 個までですが、2 個あります: Button.stories.tsx, Icon.stories.tsx。",
        },
      ],
      filename: join(twoStories, "Button.stories.tsx"),
      name: "reports in Japanese with locale ja",
      options: [{ groups, locale: "ja" }],
    },
  ],
  valid: [
    {
      code: "export const Button = () => null;",
      filename: join(single, "Button.tsx"),
      name: "counts a file toward the first group it matches only",
      options,
    },
    {
      code: "export default {};",
      filename: join(single, "Button.stories.tsx"),
      name: "allows one file per group",
      options,
    },
    {
      code: "test('a', () => {});",
      filename: join(single, "Button.test.tsx"),
      name: "does not limit a group without max",
      options,
    },
    {
      code: "export const a = 1;",
      filename: join(single, "hooks.ts"),
      name: "does not limit files matching no group",
      options,
    },
    {
      code: "export const Button = () => null;",
      filename: join(twoStories, "Button.tsx"),
      name: "does not count files of other groups",
      options,
    },
    {
      code: "export const Child = () => null;",
      filename: join(single, "child", "Child.tsx"),
      name: "counts only files directly in the directory",
      options,
    },
  ],
});
