# Changelog

## Unreleased

## 0.0.3

- `files-per-directory`: limits how many files of each kind, such as `*.tsx` and `*.stories.tsx`, one directory may hold. The temporary mode takes it as `filesPerDirectory`.
- TypeScript 7: `propFunctions`, `propValues` and `returnFunctions` work in projects on TypeScript 7 when `@typescript/typescript6` is installed. The `typescript` peer dependency no longer has an upper bound.

## 0.0.2

- Temporary mode: the `file-contract` command checks a project with `file-contract` and `allowed-files` without installing or configuring the plugin there, such as `npx -p eslint -p @typescript-eslint/parser -p eslint-plugin-file-contract file-contract src`.

## 0.0.1

First release.
The rules were extracted from the [curio](https://github.com/ksugawara61/curio) monorepo, where they ran as `curio/file-contract` and `curio/allowed-files`.

- `file-contract`: declares per file role what a file may import, export and declare.
- `allowed-files`: declares which files may exist under a directory.
- Works with oxlint (`jsPlugins`) and ESLint 9 and 10 (flat config).
- Messages in English by default, and in Japanese with `locale: "ja"`.
