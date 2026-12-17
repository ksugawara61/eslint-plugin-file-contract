// The temporary mode's config with a named import group shared by every rule.
import { allowedFiles, service, view } from "./contracts.mjs";

export default [
  {
    settings: {
      "file-contract": { importGroups: { react: [{ from: "react" }] } },
    },
  },
  { files: ["src/**/*.{ts,tsx}"], allowedFiles },
  {
    files: ["src/features/*/service.ts"],
    fileContract: { ...service, imports: [{ group: "react" }] },
  },
  { files: ["src/features/*/index.tsx"], fileContract: view },
];
