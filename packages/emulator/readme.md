# @tsgram/emulator

In-memory Telegram Bot API emulator for testing bots: no token, no network,
no BotFather. It keeps a chat in memory, answers the bot's API calls the way
Telegram does, and lets a test act as the user — send a message, tap a
button, react — then assert on what the bot replied.

It works with a bot built on any library. A bot on
[`tsgram`](https://www.npmjs.com/package/tsgram) takes its client directly;
a bot on grammY, Telegraf or anything else talks to it over HTTP.

```bash
npm install -D @tsgram/emulator
```

## A bot on grammY, Telegraf or any other library

`serve()` from `@tsgram/emulator/node` puts the emulator on a local port and
answers `/bot<token>/<method>` the way `api.telegram.org` does: JSON,
urlencoded and multipart bodies, files and `attach://`, the `{ ok, result }`
envelope. Point the library's API root at it; any token works.

```ts
import { Bot } from "grammy"
import { makeTgBotEmulator } from "@tsgram/emulator"
import { serve } from "@tsgram/emulator/node"

const emulator = makeTgBotEmulator()
const server = await serve(emulator) // http://127.0.0.1:<free port>

const bot = new Bot("123:abc", { client: { apiRoot: server.url } })
bot.command("start", (ctx) => ctx.reply("Hello!"))
bot.start()

emulator.sendMessage("/start")
console.log((await emulator.nextBotMessage()).text) // "Hello!"

await bot.stop()
await server.close()
```

Telegraf is the same with `new Telegraf(token, { telegram: { apiRoot: server.url } })`;
a bot in another process or language gets `server.url` as its API root.

Without a port: `emulator.fetch` is the same server as a function shaped like
the global `fetch`, for a client that accepts a custom `fetch`.

## A bot on tsgram

```ts
import { createBot } from "tsgram"
import { makeTgBotEmulator } from "@tsgram/emulator"

const emulator = makeTgBotEmulator()

const bot = await createBot()
  .command("/start", ({ ctx }) => ctx.reply("Hello!"))
  .run({ client: emulator.client })

emulator.sendMessage("/start")

const reply = await emulator.nextBotMessage()
console.log(reply.text) // "Hello!"

bot.stop()
```

No HTTP at all here, so it runs in the browser too: the
[tsgram playground](https://tg-bot-sdk.website/playground/) runs bots on it in
a Web Worker.

## Scope: a private chat with your bot

The emulator deliberately models **one private 1:1 conversation** between one
user and the bot — the mode most bots are built and tested in first, and the
mode the playground's virtual phone shows. Everything below happens inside
that single chat. Groups, channels, forum topics, and communities are not
modeled (yet — see
[docs/todo.md](https://github.com/kondaurovDev/tg-bot-sdk/blob/main/packages/emulator/docs/todo.md));
methods that only make sense there return a regular "not supported" error.

## What it emulates

Inside that private chat — the Bot API surface a typical bot needs:

- `get_updates` — with real long-poll semantics (a pending call resolves the
  moment an update is pushed) and offset-based confirmation; `delete_webhook`
  and `get_webhook_info` answer as if no webhook was ever set
- **Messaging** — `send_message`, `edit_message_text`, `edit_message_caption`,
  `edit_message_reply_markup`, `delete_message(s)`, `forward_message`,
  `copy_message`, `reply_parameters`, `parse_mode: "HTML"` → real `entities`
- **Streaming drafts** (Bot API 9.3+) — `send_message_draft` with the
  "Thinking…" placeholder and animated draft updates; sending a message
  finalizes the draft
- **Rich messages** (Bot API 10.1+) — `send_rich_message` and
  `send_rich_message_draft`: `blocks` pass through, `html` is converted to
  blocks; `edit_message_text` accepts `rich_message` too
- **Media** — `send_photo/document/video/audio/voice/animation/sticker/dice/location/contact`;
  uploaded `file_content` payloads round-trip through `get_file` /
  `client.getFile`
- **Chat-level** — `send_chat_action`, `set_message_reaction`,
  `answer_callback_query`, `get_me`, `get_chat`
- **Inline mode** — `answer_inline_query`: the results land in
  `emulator.inlineResults`, and `chooseInlineResult` picks one
- **Widgets** (Bot API 10.4+) — `send_widget`, `send_shared_widget`,
  `answer_widget_query`, `edit_message_widget_data`, `edit_shared_widget_data`;
  `emulator.widgetRequest(message_id, data)` sends a request from the widget
- **Bot profile** — `set_my_commands` / `get_my_commands`, name, description
  and short description, `set_my_profile_photo`, `get_user_profile_photos`
- **Bot settings** (Bot API 10.5+) — `set_my_settings`: `get_me` reports what
  it set

Unknown methods return a regular `NotOkResponse` client error, so bots degrade
the same way they would against the real API.

## Observing drafts, actions, and reactions

```ts
emulator.draft // current streamed draft (or null)
emulator.reactions // reactions by message id
emulator.subscribe((event) => {}) // + draft / draft_cleared / chat_action / reactions
```

## Acting as the user

```ts
emulator.sendMessage("/help")        // delivers a `message` update
emulator.sendMessage("yes", { reply_to: 12 }) // reply — embeds reply_to_message
emulator.tapButton("color:red")      // taps an inline button → `callback_query` update
emulator.deleteMessage(12)           // removes from the chat (no update, like real TG)
emulator.sendPhoto(file)             // media updates; bytes round-trip via getFile
emulator.sendDocument(file, { caption: "notes" })
emulator.editMessage(id, "fixed")    // → `edited_message` update
emulator.react(id, "👍")             // → `message_reaction` update (null clears)
emulator.sendInlineQuery("cats")     // → `inline_query`; bot answers…
emulator.chooseInlineResult("r1")    // …→ `chosen_inline_result` + chat message
emulator.widgetRequest(id, "move:4") // → `widget_query`; resolves with the bot's answer
emulator.pushUpdate({ ... })         // escape hatch: deliver any update
```

## Observing the chat

```ts
emulator.messages // chat history snapshot
emulator.subscribe((event) => {}) // message / message_edited / message_deleted / callback_answered
await emulator.nextBotMessage() // wait for the bot's next message
await emulator.nextEvent((e) => e.type === "callback_answered")
```

## Docs

- Guides and the interactive playground: https://tg-bot-sdk.website
- [docs/architecture.md](https://github.com/kondaurovDev/tg-bot-sdk/blob/main/packages/emulator/docs/architecture.md)
  — module map and how the emulator works inside
- [docs/todo.md](https://github.com/kondaurovDev/tg-bot-sdk/blob/main/packages/emulator/docs/todo.md)
  — known gaps against Bot API 10.5
