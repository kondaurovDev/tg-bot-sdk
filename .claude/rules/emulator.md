---
paths:
  - "packages/emulator/**"
---

# `packages/emulator`: in-memory Bot API

- `makeTgBotEmulator()` returns a `TgBotClient`-compatible client with real long-poll `get_updates`, one private chat, and user-side actions (`sendMessage`, `tapButton`, `react`, …).
- `bot.run()` / `createWebhook()` accept `client` instead of `bot_token`, so a bot runs against it unchanged. The website playground runs it in a Web Worker for its virtual mode.
- Read `docs/architecture.md` before changing it (module map, the single mutable state, the flows) and keep it and `docs/todo.md` (the gap list against the current Bot API) in step with the code.
- Guiding rule: emulate faithfully what bots commonly exercise in tests and the playground; stay lenient elsewhere.
- `MethodTable` (`src/methods/client.ts`) is typed against the generated `Api`: a handler in `src/methods/` takes the method's real input and returns its real result, or the package does not compile. A new method is a function `(state) => (input) => result` in the right `methods/*.ts`, bound under its snake_case name in that file's factory (`table.ts` merges them).
- `src/` is folders by concept with only `index.ts` at the root, and functions stay within the size rules — both enforced by `pnpm lint` (`tools/lint`, `.oxlintrc.json`).
- `tsgram` is its one dependency: the types and the client at runtime, the bot framework only in the tests. All of it resolves through `tsgram`'s `dist/` — rebuild `tsgram` first.
