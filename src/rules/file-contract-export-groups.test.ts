import { runRuleTests } from "../test-utils/rule-tester.ts";
import { fileContract } from "./file-contract.ts";

type Json = boolean | Json[] | number | string | { [key: string]: Json };

const settings: { "file-contract": { [key: string]: Json } } = {
  "file-contract": {
    exportGroups: {
      mocks: [
        {
          asConst: true,
          kind: "constant",
          name: "*Mocks",
          satisfies: ["Record<string, Handler[]>"],
        },
      ],
      service: [
        {
          kind: "function",
          name: "useService",
          returnFunctions: ["handle*"],
        },
        { kind: "type", name: "Params" },
      ],
    },
  },
};

const contract: Json = {
  declarations: ["constant"],
  exports: [{ group: "service" }, { kind: "type", name: "Item" }],
  role: "service.ts",
};

runRuleTests("file-contract", fileContract, {
  invalid: [
    {
      code: "export const fetchItems = () => [];",
      errors: [
        {
          message:
            "service.ts cannot export function fetchItems. Allowed exports: service (function useService, type Params), type Item.",
        },
      ],
      name: "lists a group by its name and entries",
      options: [contract],
      settings,
    },
    {
      code: "export const fetchItems = () => [];",
      errors: [
        {
          message:
            "service.ts では関数 fetchItems を export できません。export できるのは service（関数 useService, 型 Params）, 型 Item です。",
        },
      ],
      name: "lists a group by its name in Japanese",
      options: [contract],
      settings: {
        "file-contract": { ...settings["file-contract"], locale: "ja" },
      },
    },
    {
      code: "export const useService = () => ({ open: () => {} });",
      errors: [
        {
          message:
            "In service.ts, the function open in the object returned by function useService must be named handle*.",
        },
      ],
      name: "checks the fields of the entries in a group",
      options: [contract],
      settings,
    },
    {
      code: "export const itemPropsMocks = { list: [] } satisfies Record<string, Handler[]>;",
      errors: [
        {
          message:
            "In mock.ts, the initializer of constant itemPropsMocks must end with `as const` (optionally followed by `satisfies`).",
        },
      ],
      name: "keeps the fields of a group entry not given",
      options: [
        { exports: [{ group: "mocks", name: "*PropsMocks" }], role: "mock.ts" },
      ],
      settings,
    },
  ],
  valid: [
    {
      code: [
        "export type Params = { id: string };",
        "export type Item = { id: string };",
        "export const useService = (params: Params) => ({ handleOpen: () => params });",
      ].join("\n"),
      name: "allows the entries of a group",
      options: [contract],
      settings,
    },
    {
      code: "export const itemPropsMocks = { list: [] } as const satisfies Record<string, Handler[]>;",
      name: "replaces fields of the entries in a group with the group entry's",
      options: [
        { exports: [{ group: "mocks", name: "*PropsMocks" }], role: "mock.ts" },
      ],
      settings,
    },
  ],
});
