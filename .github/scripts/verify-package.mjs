// Checks a packed tarball before it is published.
// The tarball has to ship the built dist/ for every entry point in package.json,
// and must declare no install-time scripts, so projects that install the package
// never need to allow its builds (pnpm `allowBuilds`).
//
// Usage: node .github/scripts/verify-package.mjs <package.tgz>
import { execFileSync } from "node:child_process";

const tarball = process.argv[2];
if (!tarball) {
  console.error("Usage: node verify-package.mjs <package.tgz>");
  process.exit(2);
}

const files = new Set(
  execFileSync("tar", ["-tzf", tarball], { encoding: "utf8" })
    .split("\n")
    .filter(Boolean)
    .map((file) => file.replace(/^package\//, "")),
);
const pkg = JSON.parse(
  execFileSync("tar", ["-xzOf", tarball, "package/package.json"], {
    encoding: "utf8",
  }),
);

const errors = [];

const entries = [
  pkg.main,
  pkg.types,
  ...Object.values(pkg.exports ?? {}).flatMap((entry) =>
    typeof entry === "string" ? [entry] : Object.values(entry),
  ),
  ...Object.values(pkg.bin ?? {}),
].filter(Boolean);
for (const entry of new Set(entries)) {
  const file = entry.replace(/^\.\//, "");
  if (!files.has(file)) errors.push(`missing ${file}`);
}

// Only the build output and the docs belong in the package.
for (const file of files) {
  if (
    file.startsWith("src/") ||
    file.startsWith("test/") ||
    file.endsWith(".test.js")
  ) {
    errors.push(`${file} should not be in the package`);
  }
}

for (const script of ["preinstall", "install", "postinstall", "prepare"]) {
  if (pkg.scripts?.[script]) {
    errors.push(`scripts.${script} runs when the package is installed`);
  }
}

if (errors.length > 0) {
  console.error(
    `${tarball}:\n${errors.map((error) => `  - ${error}`).join("\n")}`,
  );
  process.exit(1);
}
console.log(
  `${tarball}: ${files.size} files, dist/ is built, no install-time scripts`,
);
