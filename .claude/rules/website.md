---
paths:
  - "apps/website/**"
---

# `apps/website`: the docs site

- Astro + Starlight documentation site, https://tg-bot-sdk.website. Deployed by `.github/workflows/deploy-website.yml`.
- The playground is `packages/playground`; `src/pages/playground.astro` only mounts it as a React island (`client:only`). No other framework: the API reference's "try it" widget is a vanilla custom element, `<tg-api-runner>` (`src/api-runner.ts`, styles in `src/styles/custom.css`), loaded by `src/components/PageTitle.astro`. The codegen writes only the tag with the method and its fields (`packages/tsgram/codegen/service/markdown.ts`).
- `/llms.txt` and `/llms-full.txt` are generated from the guide pages by `src/pages/llms*.txt.ts` — a new guide page shows up there without editing them.
- The API reference pages (`src/content/docs/api/types/`) and `public/bot-api.json`, `public/mini-app.json` are written by the codegen (`packages/tsgram/codegen`) and not tracked; `src/data/bot-api-stats.json` and the counts in `src/content/docs/faq.mdx` are tracked and rewritten by it.
- The dev server runs under procdeck (`procdeck.config.json`, proc `website`).
