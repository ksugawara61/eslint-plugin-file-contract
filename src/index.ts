import { createRequire } from "node:module";
import type { Rule } from "@oxlint/plugins";
import { allowedFiles } from "./rules/allowed-files.ts";
import { fileContract } from "./rules/file-contract.ts";

const { version } = createRequire(import.meta.url)("../package.json") as {
  version: string;
};

type Plugin = {
  meta: { name: string; version: string };
  rules: Record<"allowed-files" | "file-contract", Rule>;
};

const plugin: Plugin = {
  meta: { name: "file-contract", version },
  rules: {
    "allowed-files": allowedFiles,
    "file-contract": fileContract,
  },
};

export default plugin;
export { allowedFiles, fileContract };
export type { DeclarationKind, Locale } from "./messages.ts";
export type { AllowedFilesOptions } from "./rules/allowed-files.ts";
export type {
  ExportEntry,
  FileContractOptions,
  ImportEntry,
  OptionsParamEntry,
  ParamTypeEntry,
  PropValuesEntry,
} from "./rules/file-contract.ts";
export type { SignatureEntry } from "./utils/export-signature.ts";
