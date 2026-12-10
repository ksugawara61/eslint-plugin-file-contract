# Changelog

## Unreleased

## 0.0.1

First release.
The rules were extracted from the [curio](https://github.com/ksugawara61/curio) monorepo, where they ran as `curio/file-contract` and `curio/allowed-files`.

- `file-contract`: declares per file role what a file may import, export and declare.
- `allowed-files`: declares which files may exist under a directory.
- Works with oxlint (`jsPlugins`) and ESLint 9 and 10 (flat config).
- Messages in English by default, and in Japanese with `locale: "ja"`.
