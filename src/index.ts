import { createRequire } from "node:module";
import type { Rule } from "@oxlint/plugins";
import { allowedFiles } from "./rules/allowed-files.ts";
import { cognitiveComplexityRule as cognitiveComplexity } from "./rules/cognitive-complexity.ts";
import { fileContract } from "./rules/file-contract.ts";
import { filesPerDirectory } from "./rules/files-per-directory.ts";
import { maxParamProperties } from "./rules/max-param-properties.ts";
import { maxReturnProperties } from "./rules/max-return-properties.ts";

const { version } = createRequire(import.meta.url)("../package.json") as {
  version: string;
};

type Plugin = {
  meta: { name: string; version: string };
  rules: Record<
    | "allowed-files"
    | "cognitive-complexity"
    | "file-contract"
    | "files-per-directory"
    | "max-param-properties"
    | "max-return-properties",
    Rule
  >;
};

const plugin: Plugin = {
  meta: { name: "file-contract", version },
  rules: {
    "allowed-files": allowedFiles,
    "cognitive-complexity": cognitiveComplexity,
    "file-contract": fileContract,
    "files-per-directory": filesPerDirectory,
    "max-param-properties": maxParamProperties,
    "max-return-properties": maxReturnProperties,
  },
};

export default plugin;
export {
  allowedFiles,
  cognitiveComplexity,
  fileContract,
  filesPerDirectory,
  maxParamProperties,
  maxReturnProperties,
};
export type { DeclarationKind, Locale } from "./messages.ts";
export type { AllowedFilesOptions } from "./rules/allowed-files.ts";
export type { CognitiveComplexityOptions } from "./rules/cognitive-complexity.ts";
export type {
  DeclarationEntry,
  DeclarationOption,
} from "./utils/declaration-entries.ts";
export type {
  ExportEntry,
  FileContractOptions,
  OptionsParamEntry,
  ParamTypeEntry,
  PropValuesEntry,
} from "./rules/file-contract.ts";
export type {
  FilesPerDirectoryGroup,
  FilesPerDirectoryOptions,
} from "./rules/files-per-directory.ts";
export type { SignatureEntry } from "./utils/export-signature.ts";
export type {
  ExportContractEntry,
  ExportGroupEntry,
  ExportGroups,
} from "./utils/export-groups.ts";
export type {
  ImportEntry,
  ImportFromEntry,
  ImportGroupEntry,
  ImportGroups,
} from "./utils/import-groups.ts";
export type { RoleContract, Roles } from "./utils/roles.ts";
export type { MaxParamPropertiesOptions } from "./rules/max-param-properties.ts";
export type { MaxReturnPropertiesOptions } from "./rules/max-return-properties.ts";
