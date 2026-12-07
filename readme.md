# tsgram — Telegram Bot SDK for TypeScript

[![NPM Version](https://img.shields.io/npm/v/tsgram)](https://www.npmjs.com/package/tsgram)
[![Docs](https://img.shields.io/badge/Docs-tg--bot--sdk.website-blue)](https://tg-bot-sdk.website)
[![E2E against the live Bot API](https://github.com/kondaurovDev/tg-bot-sdk/actions/workflows/e2e.yml/badge.svg)](https://github.com/kondaurovDev/tg-bot-sdk/actions/workflows/e2e.yml)
![Telegram Bot API](https://img.shields.io/badge/BotApi-10.5-blue)
![Telegram WebApp](https://img.shields.io/badge/Telegram.WebApp-10.1-orange)

Type-safe TypeScript SDK for building Telegram bots. Types are generated from the official Bot API documentation; everything else is a thin layer over native `fetch` with zero runtime dependencies.

🤖 **Try it live:** [@effect_ak_bot](https://t.me/effect_ak_bot) — [tic-tac-toe in a widget](https://t.me/effect_ak_bot?start=tictactoe), [an AI-style streaming reply](https://t.me/effect_ak_bot?start=stream), [inline-keyboard screens](https://t.me/effect_ak_bot?start=menu), [the raw JSON of any message](https://t.me/effect_ak_bot?start=inspector), and code snippets via inline mode.

## 📦 Packages

| Package                                   | What it is                                                                                                                                                          | Use it when                                                                               |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| [`tsgram`](./packages/tsgram)             | The bot framework, the HTTP client and the Bot API types in one package with zero dependencies                                                                      | Building a bot, calling the Bot API, or typing your own code                              |
| [`@tsgram/emulator`](./packages/emulator) | In-memory Bot API emulator: send messages, tap buttons, await replies — a drop-in client for `bot.run()`, or a local Bot API server for grammY, Telegraf and others | Unit-testing a bot on any library without a token, network, or BotFather (dev dependency) |

`tsgram` has three entry points, and an app gets only the ones it imports:

| Import          | What it is                                                                                                         | Use it when                                                               |
| --------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| `tsgram`        | Bot framework: fluent builder, guarded handlers, long polling **or** webhooks, inline-keyboard screens as data     | Building a bot — locally, on a VPS, or on Cloudflare Workers / Bun / Deno |
| `tsgram/client` | HTTP client: `client.execute("send_message", { … })` for every method, typed errors, automatic file uploads        | Sending notifications, managing channels, integrating Telegram in an app  |
| `tsgram/api`    | TypeScript types for the whole Bot API + Mini Apps (`Telegram.WebApp`), regenerated from https://core.telegram.org | You only need types (own client, Mini App front-end)                      |

The framework is built on the client, the client on the types; the emulator plugs into the framework as a client. Method names are `snake_case` exactly as in the official docs.

Until 2.0 these were `@effect-ak/tg-bot`, `@effect-ak/tg-bot-client`, `@effect-ak/tg-bot-api` and `@effect-ak/tg-bot-emulator`: the API is the same, [only the imports changed](https://tg-bot-sdk.website/getting-started/migration/).

## 🚀 Quick Start

Start from a template — long polling or a Cloudflare Worker, with a test on the emulator:

```bash
npm create @tsgram my-bot
```

Or add `tsgram` to a project of your own:

### Bot Framework

```bash
npm install tsgram
```

```typescript
import { createBot } from "tsgram"

await createBot()
  .command("/start", ({ ctx }) => ctx.reply("Welcome!"))
  .onText(({ payload, ctx }) => ctx.reply(`You said: ${payload.text}`))
  .run({ bot_token: "YOUR_BOT_TOKEN" })
```

### HTTP Client

The same package, without the framework:

```typescript
import { makeTgBotClient } from "tsgram/client"

const client = makeTgBotClient({
  bot_token: "YOUR_BOT_TOKEN"
})

await client.execute("send_message", {
  chat_id: 123456789,
  text: "Hello, World!"
})
```

### Webhook on Cloudflare Workers, inline-keyboard UI as data

```typescript
import { createBot, defineScreens } from "tsgram"

const screens = defineScreens({
  root: { text: "Main menu", buttons: [[{ label: "Hours", next: "hours" }]] },
  hours: { text: "Mon–Fri 9–18", parent: "root" }
})

const bot = createBot().use(screens)

export default {
  fetch: (request: Request, env: Env) =>
    bot.webhook({ bot_token: env.BOT_TOKEN, secret_token: env.WEBHOOK_SECRET })(request)
}
```

A complete, deployable demo (several bots behind one token, KV state, GitHub Actions deploy) lives in [`apps/example/`](./apps/example) — it is the bot running as [@effect_ak_bot](https://t.me/effect_ak_bot).

### Test without a token

```bash
npm install -D @tsgram/emulator
```

```typescript
import { createBot } from "tsgram"
import { makeTgBotEmulator } from "@tsgram/emulator"

const emulator = makeTgBotEmulator()

const bot = await createBot()
  .command("/start", ({ ctx }) => ctx.reply("Welcome!"))
  .run({ client: emulator.client })

emulator.sendMessage("/start")
const reply = await emulator.nextBotMessage()
expect(reply.text).toBe("Welcome!")

bot.stop()
```

The same handlers, the same polling loop — every API call stays in memory. The emulator also models inline buttons, drafts (`ctx.stream`), reactions, media and inline mode; see [Testing Bots](https://tg-bot-sdk.website/bot-runner/testing-bots/).

The emulator speaks the Bot API over HTTP too, so a bot built with grammY, Telegraf or any other library can be tested against it: `serve(emulator)` from `@tsgram/emulator/node` puts it on a local port, and the library's API root points there. See [Testing grammY and Telegraf Bots](https://tg-bot-sdk.website/bot-runner/testing-other-libraries/).

## 🎯 Key Features

- **Always Up-to-Date**: Types generated from official Telegram API documentation
- **Fully Type-Safe**: Complete TypeScript support for all API methods and types; errors are tagged unions
- **Runs Anywhere**: native `fetch`, no dependencies — Node.js 20+, Bun, Deno, Cloudflare Workers, browsers
- **Polling or Webhooks**: long polling needs no public URL; webhooks verify Telegram's secret token out of the box
- **Screens**: inline-keyboard navigation declared as data (`defineScreens`) — Back, actions, edit-in-place handled for you
- **Streaming replies**: `ctx.stream(source)` sends a "Thinking…" placeholder, a live draft per chunk, then the final message — feed it a string or an LLM token stream
- **Testable**: `@tsgram/emulator` runs your bot against an in-memory Bot API — no token, no network, works in unit tests and in the browser

## 📚 Documentation

Full documentation and API reference: **[tg-bot-sdk.website](https://tg-bot-sdk.website)**

- [Introduction](https://tg-bot-sdk.website/getting-started/introduction/)
- [Quick Start](https://tg-bot-sdk.website/getting-started/quick-start/)
- [API Reference](https://tg-bot-sdk.website/api/)

## 🤖 For LLMs and Coding Agents

- **[tg-bot-sdk.website/llms.txt](https://tg-bot-sdk.website/llms.txt)** — index of the docs with the conventions that matter; **[llms-full.txt](https://tg-bot-sdk.website/llms-full.txt)** — all guides in one file
- **[bot-api.json](https://tg-bot-sdk.website/bot-api.json)** / **[mini-app.json](https://tg-bot-sdk.website/mini-app.json)** — machine-readable Bot API and Mini Apps specs
- The package READMEs document the full API surface; repo conventions for agents are in [`.claude/CLAUDE.md`](./.claude/CLAUDE.md)

## 🎮 Playground

Try it in your browser: **[Telegram Bot Playground](https://tg-bot-sdk.website/playground/)**

Edit a bot in Monaco and chat with it in a virtual Telegram client powered by the emulator — no token needed. Switch to "real" mode with a bot token to talk to your actual bot.

## 🛠️ Development

### Setup

```bash
pnpm install
pnpm build
```

### CI/CD

Push to `main` triggers two GitHub Actions workflows:

1. **Build** — runs `pnpm build`, `pnpm typecheck`, and `pnpm test`
2. **Release** — runs after a successful Build, uses [changesets](https://github.com/changesets/changesets) to version and publish packages to npm

To release a new version:

1. Create a changeset: `pnpm changeset`
2. Commit the generated changeset file and merge to `main`
3. The Release workflow will open a "Release" PR that bumps versions
4. Merge the PR — packages are automatically published to npm

Packages are published with [npm provenance](https://docs.npmjs.com/generating-provenance-statements) via OIDC between GitHub Actions and npm, so every published version is cryptographically signed and linked back to its source commit and workflow run.

## Contributing

Bug reports and pull requests are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). To report a vulnerability, see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
