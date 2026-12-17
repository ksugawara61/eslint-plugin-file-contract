// The temporary mode's config with named import and export groups shared by every rule.
import { allowedFiles, service, view } from "./contracts.mjs";

export default [
  {
    settings: {
      "file-contract": {
        exportGroups: { component: view.exports },
        importGroups: { react: [{ from: "react" }] },
      },
    },
  },
  { files: ["src/**/*.{ts,tsx}"], allowedFiles },
  {
    files: ["src/features/*/service.ts"],
    fileContract: { ...service, imports: [{ group: "react" }] },
  },
  {
    files: ["src/features/*/index.tsx"],
    fileContract: { ...view, exports: [{ group: "component" }] },
  },
];
