Write all code, comments, commit messages, and documentation in English.

Do not run `changeset version` or `changeset publish` locally. CI/CD handles building, versioning, and publishing via OIDC.

## Project overview

Monorepo (`pnpm workspaces`). Two npm packages are published: `tsgram` and `@tsgram/emulator` (until 2.0 they were four, under the `@effect-ak/` scope).

- **`packages/tsgram`** — The published `tsgram`: one package, three entry points, each a folder of `src/`.
  - **`src/api`** (`tsgram/api`) — TypeScript types for the Telegram Bot API and Mini Apps, generated from the official docs by `codegen/`.
  - **`src/client`** (`tsgram/client`) — Lightweight HTTP client (`makeTgBotClient()`). Native `fetch`, zero runtime deps, discriminated union results (`ok: true/false`), automatic FormData serialization, message effect emoji mapping.
  - **`src/bot`** (`tsgram`) — High-level bot framework: builder API, guarded handlers, long polling, webhooks, `defineScreens`.
- **`packages/emulator`** — `@tsgram/emulator`: in-memory Bot API for tests and the playground's virtual mode.
- **`packages/emulator-react`** — React chat UI over the emulator (`<Chat>`, `<PhoneFrame>`), talking to it through an `EmulatorPort`. Private for now.
- **`packages/playground`** — The website's playground as a React component (Monaco, the bot worker, the console, the examples). Private, never published.
- **`packages/e2e`** — Calls the real Bot API and validates every response against the generated spec; the `E2E` workflow runs it daily and on every new docs snapshot. Private, never published.
- **`apps/website/`** — Astro + Starlight documentation site (https://tg-bot-sdk.website); mounts the playground on `/playground`.
- **`apps/example/`** — Live demo: a Cloudflare Worker hosting several demo bots.
- **`docs/`** — Local markdown notes and plans (not published).

Dependency chain: inside `tsgram`, `api` <- `client` <- `bot`, by relative imports; `emulator` depends on `tsgram` (its types and client; the framework only in its tests); `emulator-react` on `tsgram` and `emulator`; `playground` on all of them. Packages resolve each other through `dist/`, so a change in one is visible to the next only after it is rebuilt — except `playground`, which the website compiles from source (its worker and Monaco need the website's Vite).

The details of each package and app load from `.claude/rules/` when you touch its files. Updating to a new Bot API version is the `bot-api-update` skill; looking at the site in the iOS simulator is `simulator`, and the playground's smoke test `playground-sim`.

## Key conventions

- TypeScript strict mode, ESNext target, ESM + CJS dual output via tsdown (`tsdown.config.ts` in each package). TypeScript 7: `tsc` is the native compiler and the `typescript` package has no JavaScript API, so a tool that needs one does not work here.
- No semicolons, no trailing commas (oxfmt).
- Effect-ts is used ONLY in codegen (`packages/tsgram/codegen/`), NOT in runtime packages.
- Native `fetch` everywhere, no external HTTP libraries.
- Error handling via tagged discriminated unions, not exceptions.
- No type assertions (`as`), `any` or non-null `!` in `packages/*/src` — oxlint enforces it. Reach for narrowing (`in`, type guards), a function generic in the key, or a real runtime check first. The few assertions the compiler cannot do without carry an `oxlint-disable-next-line` and a comment saying why; a new one needs the same.
- Functional style: builder pattern, handler chaining, immutable data.
- Snake_case Telegram API method names (e.g. `send_message`) are converted to camelCase for HTTP paths internally.
- Webhook handlers must support `secret_token`; never add code paths that process updates without it being verifiable. Code that receives webhook requests outside `createWebhook` (a router for several bots) goes through `parseWebhookRequest` and refuses to run without a secret.

## Build & test

```bash
pnpm build        # build all packages (includes codegen)
pnpm typecheck    # tsc --noEmit across all packages
pnpm test         # vitest across all packages
pnpm lint         # oxlint
pnpm format:check # oxfmt check (pnpm format to write)
```

CI: GitHub Actions, Node.js 24, pnpm at the version pinned in `packageManager`; actions pinned to commit SHAs (`pinact run`, config `.github/pinact.yml`). Build checks generated files, format, lint, types, tests and pins. Release (changesets, npm provenance) and Deploy Demo run after a green Build of `main`; the website deploys from Release, once packages are published.

Dependencies are updated by hand, in one commit, not by pull requests from Dependabot: it only raises alerts. pnpm itself refuses a version published less than a day ago (`minimumReleaseAge`). Held back on purpose, each a migration of its own:

- `effect` 3: version 4 means rewriting codegen.
- `monaco-editor` 0.54: the npm package is only the types for the copy the playground loads from the CDN (`MONACO_CDN` in `packages/playground/src/monaco.ts`), so both move together; 0.55+ moves the TypeScript API to a top-level namespace and needs a check in the browser.

## Sandbox and guarded commands

- Bash runs sandboxed. Call binaries directly — `node_modules/.bin/tsc`, `vitest`, `oxfmt`, `oxlint`, `tsdown` (from a package directory: `../../node_modules/.bin/…`); `pnpm exec`, `pnpm dlx` and `npx` may start an install that cannot complete there.
- `pnpm build` and codegen run outside the sandbox (the `tsx` CLI cannot open its IPC pipe inside it, and `gen:refresh` downloads the docs), only in the spellings listed in `.claude/settings.json`, from the repo root with no `cd` in the same command.
- Dependencies are installed by the author. When `node_modules` is missing, say so and ask for `pnpm install` instead of running it.
- `.claude/hooks/guard.ts` asks before deploys, releases, calls to the live bot, `git push` and history rewrites, dependency changes and package runners. Deploys and releases are CI's job; push only on an explicit ask.
