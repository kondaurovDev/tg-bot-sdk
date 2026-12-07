---
title: Testing grammY and Telegraf Bots
description: Test a Telegram bot built on grammY, Telegraf or any other library against an in-memory Bot API — no token, no network
---

`@tsgram/emulator` is an in-memory Telegram Bot API. A bot built on any
library can run against it: the emulator listens on a local port and answers
the same HTTP requests `api.telegram.org` does. The bot keeps its own polling
loop and handlers; your test acts as the user and checks what the bot
replied. No token, no network, no BotFather.

```bash
npm install -D @tsgram/emulator
```

## grammY

Point the bot's API root at `serve(emulator)`:

```typescript
import { Bot } from "grammy"
import { makeTgBotEmulator } from "@tsgram/emulator"
import { serve } from "@tsgram/emulator/node"
import { afterEach, expect, it } from "vitest"

const makeBot = (apiRoot: string) => {
  const bot = new Bot("123:abc", { client: { apiRoot } })
  bot.command("start", (ctx) =>
    ctx.reply("Pick a color", {
      reply_markup: { inline_keyboard: [[{ text: "Red", callback_data: "color:red" }]] }
    })
  )
  bot.callbackQuery(/^color:(.+)$/, async (ctx) => {
    await ctx.answerCallbackQuery()
    await ctx.editMessageText(`You picked ${ctx.match[1]}`)
  })
  return bot
}

it("shows a menu and reacts to a tap", async () => {
  const emulator = makeTgBotEmulator()
  const server = await serve(emulator)
  const bot = makeBot(server.url)
  bot.start()

  try {
    emulator.sendMessage("/start")
    expect((await emulator.nextBotMessage()).text).toBe("Pick a color")

    const edited = emulator.nextEvent((e) => e.type === "message_edited")
    emulator.tapButton("color:red")
    await edited
    expect(emulator.messages.at(-1)?.text).toBe("You picked red")
  } finally {
    await bot.stop()
    await server.close()
  }
})
```

`emulator.sendMessage("/start")` is the user typing: the emulator builds the
`Message` (with its `bot_command` entity), queues the `Update`, and wakes the
bot's pending `getUpdates` at once, so the test never waits for a poll cycle.
`tapButton` finds the button in the bot's inline keyboard and sends the
`callback_query`; if the keyboard has no such button, the test fails right
there.

## Telegraf

The same with Telegraf's `apiRoot`:

```typescript
import { Telegraf } from "telegraf"
import { makeTgBotEmulator } from "@tsgram/emulator"
import { serve } from "@tsgram/emulator/node"

const emulator = makeTgBotEmulator()
const server = await serve(emulator)

const bot = new Telegraf("123:abc", { telegram: { apiRoot: server.url } })
bot.start((ctx) => ctx.reply("Hello!"))
bot.launch()

emulator.sendMessage("/start")
console.log((await emulator.nextBotMessage()).text) // "Hello!"

bot.stop()
await server.close()
```

## Any Other Library or Language

`serve` listens on `127.0.0.1` on a free port (`serve(emulator, { port })`
picks one) and returns its URL. Anything that lets you set the Bot API
server URL can use it, a bot in another process or another language included:

- `POST` or `GET` `/bot<token>/<method>`; the method in any case
  (`sendMessage`, `send_message`), and `/bot<token>/test/<method>` for the
  test environment. Any token works.
- Parameters in the query string, or a JSON, urlencoded or multipart body.
  Files come as multipart parts, directly or through `attach://<name>`.
- The answer is the Bot API's: `{ "ok": true, "result": … }`, or
  `{ "ok": false, "error_code": …, "description": … }` with the code as the
  HTTP status.
- Files the bot sent are downloadable from `/file/bot<token>/<file_path>`,
  with the `file_path` that `getFile` returns.

There is no port to open in the browser or in a Worker: there,
`emulator.fetch` is the same server as a function shaped like the global
`fetch`, for a client that accepts a custom one.

## What the Bot Can Do

The emulator models one private chat between one user and the bot, and the
methods a typical bot uses there: messages and edits, inline and reply
keyboards, callback answers, media and files, reactions, chat actions,
inline mode, streamed drafts, the bot's commands and profile. A method it
does not implement answers with a regular Bot API error, so the bot fails the
way it would against Telegram. The full list is in
[What Is Emulated](/bot-runner/testing-bots/#what-is-emulated).

The user side, the observation API and the identities are the same for every
library: [Acting as the User](/bot-runner/testing-bots/#acting-as-the-user),
[Observing the Chat](/bot-runner/testing-bots/#observing-the-chat).
`delete_webhook`, which grammY and Telegraf call before they start polling,
succeeds; there is never a webhook to deliver to.
