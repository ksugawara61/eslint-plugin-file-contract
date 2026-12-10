// A temporary config with only the size limits, set low enough to report service.ts.
export default [
  {
    files: ["src/features/*/service.ts"],
    complexity: 0,
    maxLines: 3,
    maxLinesPerFunction: 2,
    maxParamProperties: { max: 1 },
    maxParams: 0,
    maxReturnProperties: { max: 2 },
  },
];
