import tsParser from "@typescript-eslint/parser";
import fileContract from "../../../dist/index.js";
import { allowedFiles, service, view } from "./contracts.mjs";

export default [
  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: {
      parser: tsParser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: { "file-contract": fileContract },
    rules: { "file-contract/allowed-files": ["error", allowedFiles] },
  },
  {
    files: ["src/features/*/service.ts"],
    rules: { "file-contract/file-contract": ["error", service] },
  },
  {
    files: ["src/features/*/index.tsx"],
    rules: { "file-contract/file-contract": ["error", view] },
  },
];
