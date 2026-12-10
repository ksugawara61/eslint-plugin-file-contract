// The temporary mode's config, read by `file-contract` without any ESLint config.
import { allowedFiles, service, view } from "./contracts.mjs";

export default [
  { files: ["src/**/*.{ts,tsx}"], allowedFiles },
  { files: ["src/features/*/service.ts"], fileContract: service },
  { files: ["src/features/*/index.tsx"], fileContract: view },
];
