# tools/lint

The repo's own oxlint rules, loaded by `jsPlugins` in the root `.oxlintrc.json`.

- `repo/src-layout` — `src/` holds only the facade `index.ts` and folders by
  concept, none of them a folder of one module; `test/` holds folders named for
  the part of `src/` they check.

The import boundaries are oxlint's own `no-restricted-imports`, set per folder
in `.oxlintrc.json`: inside `tsgram` the layers are `api` <- `client` <- `bot`
and nothing comes from outside the package; no package's `src/` imports
Effect, codegen, the tests or an app; the emulator's `src/` takes `tsgram/api`
and `tsgram/client`, never the framework.

Ambient declarations (`*.d.ts`, such as `vite-env.d.ts`) are not modules and
may sit anywhere.

Every package is under this rule and the size rules (function and file length,
complexity, depth, parameters, nesting) set in `.oxlintrc.json`. A function
that outgrows them is split, not exempted.
