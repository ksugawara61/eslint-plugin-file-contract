const oxlintReports = (stdout) =>
  JSON.parse(stdout).diagnostics.map((diagnostic) => [
    diagnostic.filename,
    diagnostic.code.replace(/^(?:file-contract|eslint)\((.+)\)$/, "$1"),
    diagnostic.message,
  ]);

const eslintReports = (stdout, cwd) =>
  JSON.parse(stdout).flatMap((file) =>
    file.messages.map((message) => [
      file.filePath.slice(cwd.length + 1).replaceAll("\\", "/"),
      message.ruleId.replace(/^file-contract\//, ""),
      message.message,
    ]),
  );

/** [file, rule, message] for every report in a run's JSON output. */
export const reportsOf = (run) =>
  run.engine === "oxlint"
    ? oxlintReports(run.stdout)
    : eslintReports(run.stdout, run.cwd);

export const sorted = (reports) =>
  reports.toSorted((a, b) => a.join("\n").localeCompare(b.join("\n")));
