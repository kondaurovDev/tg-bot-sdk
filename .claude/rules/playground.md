---
paths:
  - "packages/playground/**"
---

# `packages/playground`: the website's playground

- `<Playground>` (`src/playground/playground.tsx`, a shell over the session hook in `session.ts`, the editor actions in `code.ts` and the header, toolbar and side components): Monaco on the left, on the right the emulator chat (`<Chat>` from `emulator-react`) or the real-bot panel, the console below. Private, never published.
- Ships as source (`exports` point at `src/`): the website's Vite compiles it, resolving `?raw` imports (the examples, and every `.d.ts` in `tsgram`'s `dist/` for Monaco: `src/editor/sdk-types.ts` turns them into ambient modules) and the worker (`new URL("./bot-worker.ts", import.meta.url)`). It has no build step; it typechecks and tests on its own.
- The bot runs in a Web Worker (`src/runner/bot-worker.ts`), one per run: `src/runner/bot-runner.ts` starts it and hands the chat a new `EmulatorPort` over `postMessage`. Messages are typed in `src/runner/protocol.ts`.
- `src/` is folders by concept — `playground/`, `runner/`, `editor/`, `examples/`, `console/`, `real/` (connecting a real bot) — with only `index.ts` at the root, and components within the size rules; both are `pnpm lint`.
- The examples are `examples/*.ts`, typechecked with the package; `src/examples/examples.ts` lists them. A new example also gets a case in the website's smoke test (`apps/website/tests/e2e/playground.ts`).
- Links: `?example=rich` opens an example, `#code=…` carries code (deflate-raw, base64url; `src/playground/share.ts`). Shared code becomes the visitor's edits of that example and leaves the address bar.
- Theme: `src/playground/theme.ts` follows the docs — Starlight's `starlight-theme` in localStorage, else the system — and the header's toggle writes it back, so the site and the playground switch together.
- Styles are plain CSS (`src/styles.css`, classes prefixed `pg-`), importing the chat's. No Tailwind.
- localStorage keys (`src/playground/storage.ts`) are the ones the old Alpine playground used: visitors keep their edits and token.
