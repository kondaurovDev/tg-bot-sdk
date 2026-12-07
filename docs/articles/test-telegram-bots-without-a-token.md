---
title: Testing a Telegram bot without a token, whatever library it is built on
status: draft — publish after @tsgram/emulator with the HTTP mode is on npm (the examples follow packages/emulator/test/libraries.test.ts)
target: dev.to (then a Russian version for Habr)
tags: telegram, typescript, testing, grammy
---

# Testing a Telegram bot without a token, whatever library it is built on

Most Telegram bots I have seen are tested the same way: run the bot, open
Telegram, type `/start`, look at the reply. That works until the bot has a
menu three screens deep, a payment flow, or a handler that only fires when a
user edits a message. Then every change means clicking through the whole bot
again, by hand, with a real token.

The usual fix is to mock the API client. That tests the code around the
calls, but not the calls themselves: the update the bot gets is whatever the
mock author typed, and the polling loop, the middleware and the reply never
run together.

What I wanted instead was a **fake Telegram**: something that answers the
same HTTP requests `api.telegram.org` does, keeps a chat in memory, and lets a
test act as the user. The bot runs unchanged — its own polling loop, its own
handlers — and the test asserts on what ends up in the chat.

That is `@tsgram/emulator`. I built it for my own library,
[tsgram](https://tg-bot-sdk.website), and as of this release it speaks the Bot
API over HTTP, so it works for a bot on any library.

## A grammY bot, tested

```ts
import { Bot } from "grammy"
import { makeTgBotEmulator } from "@tsgram/emulator"
import { serve } from "@tsgram/emulator/node"
import { expect, it } from "vitest"

const makeBot = (apiRoot: string) => {
  const bot = new Bot("123:abc", { client: { apiRoot } })
  bot.command("start", (ctx) =>
    ctx.reply("Pick a color", {
      reply_markup: { inline_keyboard: [[{ text: "Red", callback_data: "red" }]] }
    })
  )
  bot.callbackQuery("red", (ctx) => ctx.editMessageText("You picked red"))
  return bot
}

it("shows a menu and reacts to a tap", async () => {
  const emulator = makeTgBotEmulator()
  const server = await serve(emulator) // 127.0.0.1, a free port
  const bot = makeBot(server.url)
  bot.start()

  emulator.sendMessage("/start")
  expect((await emulator.nextBotMessage()).text).toBe("Pick a color")

  const edited = emulator.nextEvent((e) => e.type === "message_edited")
  emulator.tapButton("red")
  await edited
  expect(emulator.messages.at(-1)?.text).toBe("You picked red")

  await bot.stop()
  await server.close()
})
```

No token, no network, no BotFather. `serve` puts the emulator on a local
port, and grammY's `apiRoot` points there, so every request the bot makes —
`getMe`, `deleteWebhook`, the long poll, `sendMessage`, `editMessageText` —
goes to the emulator instead of Telegram.

`emulator.sendMessage("/start")` is the user typing. It does what Telegram
does: builds a `Message` with a `bot_command` entity, queues an `Update`, and
wakes up the bot's pending `getUpdates` call immediately, so the test never
waits for a poll cycle. `tapButton("red")` finds the button in the bot's last
inline keyboard and sends a `callback_query`; if the keyboard does not have
that button, the test fails right there.

## A Telegraf bot, tested

The same, with Telegraf's `apiRoot`:

```ts
import { Telegraf } from "telegraf"

const server = await serve(emulator)
const bot = new Telegraf("123:abc", { telegram: { apiRoot: server.url } })
bot.start((ctx) => ctx.reply("Hello!"))
bot.launch()

emulator.sendMessage("/start")
console.log((await emulator.nextBotMessage()).text) // "Hello!"
```

The same works for a bot in another process or another language: anything
that lets you set the Bot API server URL can use `server.url`. Both grammY
and Telegraf bots run in the emulator's own test suite, so they keep working.

## What the emulator understands

It models one private chat between one user and the bot, which is where most
bot logic lives:

- **The wire protocol**: JSON, urlencoded and multipart bodies, files and
  `attach://`, the `{ ok, result }` envelope, error codes as HTTP statuses.
  Files the bot sends come back through `getFile` and the download URL.
- **Messages**: send, edit, delete, forward, copy, replies, `parse_mode:
  "HTML"` turned into real `entities`.
- **Keyboards**: inline keyboards with `tapButton`, reply keyboards, callback
  answers.
- **Media**: photos, documents, video, audio, voice, stickers, dice,
  locations, contacts.
- **The user side**: send text and media, edit their own messages, react,
  type an inline query and pick a result — each delivers the update Telegram
  would.
- **Newer API**: streamed drafts (`sendMessageDraft`), rich messages,
  widgets, bot settings.

Methods it does not implement answer with a regular Bot API error, so the bot
fails the way it would against Telegram. Groups and channels are not modeled
yet.

## Why not just mock the client?

A mock answers what you told it to. The emulator answers what Telegram
would: a reply to a message carries `reply_to_message`, an edit of a message
that is not in the chat is refused, a callback query has the message it came
from. The bug that hides between your handler and the API — a wrong
`chat_id`, a keyboard that never gets sent, an edit of the wrong message —
shows up in the test instead of in production.

It also runs in the browser: the [tsgram playground](https://tg-bot-sdk.website/playground/)
runs bots against it in a Web Worker, with a phone-shaped chat on the side.

## Try it

```bash
npm install -D @tsgram/emulator
```

The docs: [Testing grammY and Telegraf Bots](https://tg-bot-sdk.website/bot-runner/testing-other-libraries/).
The source: [github.com/kondaurovDev/tg-bot-sdk](https://github.com/kondaurovDev/tg-bot-sdk).
Issues with a bot that does not work against it are very welcome — that is
exactly what the HTTP mode needs now.
