# tools/lint

The repo's own oxlint rules, loaded by `jsPlugins` in the root `.oxlintrc.json`.

- `repo/src-layout` — `src/` holds only the facade `index.ts` and folders by
  concept, none of them a folder of one module; `test/` holds folders named for
  the part of `src/` they check.

A package comes under this rule and the size rules (function and file length,
complexity, depth, parameters) in the commit that brings it within them: the
`files` lists in `.oxlintrc.json` name the packages already there.
