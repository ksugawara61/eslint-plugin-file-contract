import { runRuleTests } from "../test-utils/rule-tester.ts";
import { fileContract } from "./file-contract.ts";

type Json = boolean | Json[] | number | string | { [key: string]: Json };

const options: Json[] = [
  {
    declarations: [
      "type",
      { annotation: ["FC<Props>"], kind: "function", renderedIn: ["Suspense"] },
    ],
    exports: [{ annotation: ["FC<Props>"], kind: "function" }],
    imports: [{ from: "react" }, { from: "./service" }],
    role: "feature view",
  },
];

const allowed =
  "Allowed declarations: type, function (annotated FC<Props>, rendered only as a child of Suspense).";

const header = `import { type FC, Suspense } from "react";
import { useService } from "./service";
type Props = { bookId: string };
`;

const suspended = (inner: string, extra = "") => `${header}
export const BookDetail: FC<Props> = (props) => (
  <Suspense fallback={<p>Loading</p>}>
    ${inner}
  </Suspense>
);
const BookDetailContent: FC<Props> = ({ bookId }) => {
  const { title } = useService({ bookId });
  return <h1>{title}</h1>;
};
${extra}`;

runRuleTests("file-contract declarations", fileContract, {
  invalid: [
    {
      code: `${header}
export const BookList: FC<Props> = () => <ul><BookRow /></ul>;
const BookRow: FC<Props> = () => <li>{formatTitle("a")}</li>;
const formatTitle = (title: string) => title.trim();
`,
      errors: [
        {
          message: `feature view cannot declare function BookRow. ${allowed}`,
        },
        {
          message: `feature view cannot declare function formatTitle. ${allowed}`,
        },
      ],
      name: "reports a helper component and a function that are not rendered inside Suspense",
      options,
    },
    {
      code: suspended(
        "<BookDetailContent {...props} />",
        "export const Other: FC<Props> = (props) => <BookDetailContent {...props} />;",
      ),
      errors: [
        {
          message: `feature view cannot declare function BookDetailContent. ${allowed}`,
        },
      ],
      name: "reports a component that is also rendered outside Suspense",
      options,
    },
    {
      code: suspended(
        "<BookDetailContent {...props} />",
        "export const Other = { BookDetailContent };",
      ),
      errors: [
        {
          message: `feature view cannot declare function BookDetailContent. ${allowed}`,
        },
      ],
      name: "reports a component that is also used as a value",
      options: [
        {
          ...(options[0] as Record<string, Json>),
          exports: [{ kind: "function" }, { kind: "constant" }],
        },
      ],
    },
    {
      code: `${header}
export const BookDetail: FC<Props> = () => (
  <Suspense fallback={<BookDetailContent bookId="a" />}>
    <p>a</p>
  </Suspense>
);
const BookDetailContent: FC<Props> = () => <h1 />;
`,
      errors: 1,
      name: "does not count a component passed to fallback as a child",
      options,
    },
    {
      code: `${header}
export const BookDetail: FC<Props> = () => <p />;
const BookDetailContent: FC<Props> = () => <h1 />;
`,
      errors: 1,
      name: "reports a component that is never rendered",
      options,
    },
    {
      code: suspended("<BookDetailContent {...props} />").replace(
        "const BookDetailContent: FC<Props>",
        "const BookDetailContent: FC",
      ),
      errors: 1,
      name: "reports a component whose annotation does not match",
      options,
    },
    {
      code: suspended("<p />"),
      errors: [
        {
          message:
            "feature view では関数 BookDetailContent を宣言できません。宣言できるのは 型, 関数 *Content（型注釈 FC<Props>、Suspense の子としてだけ描画） です。",
        },
      ],
      name: "describes the conditions in Japanese",
      options: [
        {
          declarations: [
            "type",
            {
              annotation: ["FC<Props>"],
              kind: "function",
              name: "*Content",
              renderedIn: ["Suspense"],
            },
          ],
          exports: [{ kind: "function" }],
          imports: [{ from: "react" }, { from: "./service" }],
          locale: "ja",
          role: "feature view",
        },
      ],
    },
    {
      code: suspended("<BookDetailContent {...props} />").replace(
        "const BookDetailContent",
        "const BookDetailBody",
      ),
      errors: 1,
      name: "reports a name the entry does not allow",
      options: [
        {
          declarations: [
            "type",
            { kind: "function", name: "*Content", renderedIn: ["Suspense"] },
          ],
          exports: [{ kind: "function" }],
          imports: [{ from: "react" }, { from: "./service" }],
          role: "feature view",
        },
      ],
    },
  ],
  valid: [
    {
      code: suspended("<BookDetailContent {...props} />"),
      name: "allows a component rendered only as a child of Suspense",
      options,
    },
    {
      code: suspended("<div><BookDetailContent {...props} /></div>"),
      name: "allows other elements between Suspense and the component",
      options,
    },
    {
      code: suspended(
        "<BookDetailContent {...props} />\n    <BookDetailContent {...props} />",
      ),
      name: "allows a component rendered several times inside Suspense",
      options,
    },
    {
      code: suspended("<BookDetailContent {...props} />")
        .replaceAll("Suspense", "React.Suspense")
        .replace(
          'import { type FC, React.Suspense } from "react";',
          'import React, { type FC } from "react";',
        ),
      name: "matches an element by the name written in JSX",
      options: [
        {
          ...(options[0] as Record<string, Json>),
          declarations: [
            "type",
            { kind: "function", renderedIn: ["React.Suspense"] },
          ],
        },
      ],
    },
    {
      code: `${header}
const helper = () => 1;
export const run = () => helper();
`,
      name: "keeps a kind string allowing every declaration of the kind",
      options: [
        {
          declarations: [
            "type",
            "function",
            { kind: "function", renderedIn: ["Suspense"] },
          ],
          exports: [{ kind: "function" }],
          imports: [{ from: "react" }, { from: "./service" }],
          role: "feature view",
        },
      ],
    },
    {
      code: suspended("<BookDetailContent {...props} />"),
      name: "takes the object form from a shared role",
      options: [
        {
          exports: [{ kind: "function" }],
          extends: "suspense view",
          imports: [{ from: "react" }, { from: "./service" }],
          role: "feature view",
        },
      ],
      settings: {
        "file-contract": {
          roles: {
            "suspense view": {
              declarations: [
                "type",
                { kind: "function", renderedIn: ["Suspense"] },
              ],
            },
          },
        },
      },
    },
  ],
});
