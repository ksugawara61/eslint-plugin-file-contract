export const allowedFiles = {
  allowed: ["*/index.tsx", "*/service.ts"],
  scope: "src/features",
};

export const service = {
  declarations: ["function", "type"],
  exports: [{ kind: "function", name: "use*" }, { kind: "type" }],
  imports: [{ from: "react" }],
  role: "feature service.ts",
};

export const view = {
  exports: [{ kind: "function", propFunctions: ["on*"] }],
  imports: [{ from: "react", typeOnly: true }, { from: "./service" }],
  role: "feature index.tsx",
};
