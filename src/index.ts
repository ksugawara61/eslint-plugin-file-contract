import { createRequire } from "node:module";
import type { Rule } from "@oxlint/plugins";
import { allowedFiles } from "./rules/allowed-files.ts";
import { fileContract } from "./rules/file-contract.ts";
import { filesPerDirectory } from "./rules/files-per-directory.ts";

const { version } = createRequire(import.meta.url)("../package.json") as {
  version: string;
};

type Plugin = {
  meta: { name: string; version: string };
  rules: Record<
    "allowed-files" | "file-contract" | "files-per-directory",
    Rule
  >;
};

const plugin: Plugin = {
  meta: { name: "file-contract", version },
  rules: {
    "allowed-files": allowedFiles,
    "file-contract": fileContract,
    "files-per-directory": filesPerDirectory,
  },
};

export default plugin;
export { allowedFiles, fileContract, filesPerDirectory };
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
export type {
  FilesPerDirectoryGroup,
  FilesPerDirectoryOptions,
} from "./rules/files-per-directory.ts";
export type { SignatureEntry } from "./utils/export-signature.ts";
