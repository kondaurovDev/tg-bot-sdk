---
paths:
  - "packages/tsgram/**"
---

# `packages/tsgram`: the published package

- One package, three entry points, each a folder of `src/`: `tsgram` is `src/bot` (the framework), `tsgram/client` is `src/client` (the HTTP client), `tsgram/api` is `src/api` (the generated types). `tsdown.config.ts` maps them and `exports` in `package.json` lists them.
- The layers import downwards only, by relative path: `bot` → `client` → `api`. An import the other way is a cycle, and `import/no-cycle` fails the lint.
- The entries share chunks in `dist/` (the client inside the framework, the types inside both), under file names that change with the build. Whatever reads `dist/*.d.ts` takes all of them: the playground's Monaco does (`packages/playground/src/editor/sdk-types.ts`).
- Path aliases: `~/*` is `src/`, `~codegen/*` is `codegen/`, `~test/*` is `test/`. Tests mirror the source: `test/api` (the codegen and the generated spec), `test/client`, `test/bot`.
- Until 2.0 these were three packages, `@effect-ak/tg-bot-api`, `@effect-ak/tg-bot-client` and `@effect-ak/tg-bot`; their changelogs are in `docs/history/`. The old import names live on in two places only: the playground (`LEGACY_SDK_IMPORTS`, for code visitors saved or shared) and the migration page.
- The codegen and the types: `.claude/rules/api.md`. The framework: `.claude/rules/bot.md`.
