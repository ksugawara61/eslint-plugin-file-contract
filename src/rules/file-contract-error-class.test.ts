import { runRuleTests } from "../test-utils/rule-tester.ts";
import { fileContract } from "./file-contract.ts";

type Json = boolean | Json[] | number | string | { [key: string]: Json };

const options: Json[] = [
  {
    declarations: ["errorClass"],
    exports: [{ kind: "errorClass", name: "*Error" }, { kind: "function" }],
    role: "cli.ts",
  },
];

runRuleTests("file-contract errorClass", fileContract, {
  invalid: [
    {
      code: "export class Foo {}",
      errors: [
        {
          message:
            "This statement is not allowed at the top level of cli.ts. Allowed statements: import, export, error class.",
        },
      ],
      name: "reports a class that does not extend an error",
      options,
    },
    {
      code: "class Foo extends Base {}",
      errors: 1,
      name: "reports a class that extends a class not named *Error",
      options,
    },
    {
      code: "class Foo extends errors.CliError {}",
      errors: 1,
      name: "reports a class whose superclass is not a plain identifier",
      options,
    },
    {
      code: "export class CliFailure extends Error {}",
      errors: [
        {
          message:
            "cli.ts cannot export error class CliFailure. Allowed exports: error class *Error, function.",
        },
      ],
      name: "reports an error class whose name the exports do not allow",
      options,
    },
    {
      code: "class CliError extends Error {}",
      errors: [
        {
          message:
            "cli.ts cannot declare error class CliError. Allowed declarations: function.",
        },
      ],
      name: "reports an error class when declarations leave it out",
      options: [{ declarations: ["function"], role: "cli.ts" }],
    },
    {
      code: "class CliError extends Error {}",
      errors: [
        {
          message:
            "cli.ts ではエラークラス CliError を宣言できません。宣言できるのは 関数 です。",
        },
      ],
      name: "names the kind in Japanese",
      options: [{ declarations: ["function"], locale: "ja", role: "cli.ts" }],
    },
  ],
  valid: [
    {
      code: "class CliError extends Error {}",
      name: "allows a top-level error class",
      options,
    },
    {
      code: "export class CliError extends Error { exitCode = 1; }",
      name: "allows an exported error class",
      options,
    },
    {
      code: "export class TimeoutError extends CliError {}",
      name: "allows a class that extends another *Error class",
      options,
    },
    {
      code: "class CliError extends Error {}\nexport { CliError };",
      name: "allows an error class exported by name",
      options,
    },
  ],
});
