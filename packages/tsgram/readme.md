# tsgram

[![NPM Version](https://img.shields.io/npm/v/tsgram)](https://www.npmjs.com/package/tsgram)
![NPM Downloads](https://img.shields.io/npm/dw/tsgram)
![Telegram Bot API](https://img.shields.io/badge/BotApi-10.5-blue)
![Telegram WebApp](https://img.shields.io/badge/Telegram.WebApp-10.1-orange)

Telegram bots in TypeScript, in one package with zero runtime dependencies:

| Import          | What it is                                                                                                   |
| --------------- | ------------------------------------------------------------------------------------------------------------ |
| `tsgram`        | Bot framework: fluent builder, typed handlers, long polling **or** webhooks, inline-keyboard screens as data |
| `tsgram/client` | HTTP client: one typed `execute` for every Bot API method, automatic file uploads, typed errors              |
| `tsgram/api`    | Types for the whole Bot API and Mini Apps (`Telegram.WebApp`), generated from the official docs              |

Everything is a thin layer over native `fetch` — Node.js 18+, Bun, Deno, Cloudflare Workers, browsers.

## Installation

```bash
npm install tsgram
```

```typescript
import { createBot } from "tsgram"
import { makeTgBotClient } from "tsgram/client"
import type { Message, Update } from "tsgram/api"
```

Import only what you use: a project that needs the client or the types alone imports that subpath, and nothing else ends up in its bundle.

Until 2.0 these were three packages. Moving is a rename of the imports:

| Before                                                                           | Now             |
| -------------------------------------------------------------------------------- | --------------- |
| `@effect-ak/tg-bot`                                                              | `tsgram`        |
| `@effect-ak/tg-bot-client`, `@effect-ak/tg-bot/client`                           | `tsgram/client` |
| `@effect-ak/tg-bot-api`, `@effect-ak/tg-bot/api`, `@effect-ak/tg-bot-client/api` | `tsgram/api`    |

## Quick Start

```typescript
import { createBot } from "tsgram"

const bot = createBot()
  .command("/start", ({ ctx }) => ctx.reply("Welcome!"))
  .onText(({ payload, ctx }) => ctx.reply(`You said: ${payload.text}`))
  .onCallback("confirm", ({ ctx }) => ctx.editMessageText("Confirmed ✅"))

await bot.run({ bot_token: "YOUR_BOT_TOKEN" }) // long polling
```

## How It Works

1. `createBot()` returns a builder. `.command`, `.onText`, `.onCallback` register one handler each; `.onMessage`, `.onCallbackQuery`, `.onInlineQuery`, `.on(type)` register a **list of guarded handlers** for one update type. Handlers are tried in registration order; the first whose `match` passes runs.
2. Each handler receives `{ payload, ctx }` — `payload` is the typed `Message` / `CallbackQuery` / … (not the `Update` envelope) — and **returns a `BotResponse`** (or an array of them). It never calls the API itself: the runner executes the response (`send_*`, `edit_message_text`, `answer_callback_query`, any method) and reports the outcome to `onHandleResult`.
3. `.run({ bot_token })` starts long polling; `.webhook({ bot_token, secret_token })` returns a `(Request) => Promise<Response>` handler for serverless.

## API Surface

```typescript
createBot()
  .command("/start", handler)                              // shortcuts: one handler each
  .onText(handler)
  .onCallback("data" | /regex/, handler)
  .onMessage(({ command, text, photo, document, sticker, fallback }) => [...])
  .onCallbackQuery(({ data, fallback }) => [...])         // data(string | RegExp, handler)
  .onInlineQuery(({ query, fallback }) => [...])
  .on("my_chat_member", { match?, handle })                // any other update type
  .use(plugin)                                             // e.g. defineScreens(...)
  .run({ bot_token, poll?, logger?, onHandleResult? })     // → BotInstance { stop(), reload() }
  .webhook({ bot_token, secret_token, logger?, onHandleResult? })
  // → handler(request), handler.handleUpdate(update), handler.setWebhook({ url, ... })

// handler = ({ payload, ctx }) => BotResponse | BotResponse[]   (sync or async)
// payload: Message | CallbackQuery | InlineQuery | ... — typed per update type

// ctx — available in every handler
ctx.reply(text, options?)                 // send_message to the update's chat
ctx.replyWithPhoto(photo, options?)       // send_photo
ctx.replyWithDocument(document, options?) // send_document
ctx.editMessageText(text, options?)       // edit the message this update refers to
ctx.editMessageReplyMarkup(options?)
ctx.deleteMessage()
ctx.answerCallbackQuery({ text?, show_alert? }?)
ctx.call(method, params)                  // any Bot API method
ctx.command                               // "/start" | undefined
ctx.ignore                                // do nothing

// Several calls in one handler: return an array (executed in order)
onCallback("save", ({ ctx }) => [ctx.answerCallbackQuery({ text: "Saved" }), ctx.editMessageText("✅")])

// BotResponse — build responses without ctx (rarely needed)
BotResponse.call("send_chat_action", params)    // any method with full params
BotResponse.make({ type: "message", text })     // any send_* method, chat_id filled in
BotResponse.all(a, b) / a.and(b)                // same as returning an array
BotResponse.ignore
```

Rules the runner applies for you:

- A `callback_query` handler that responds without `answer_callback_query` gets one sent automatically — buttons never hang.
- `command("/start")` also matches `/START` and `/start@your_bot` (groups).
- `ctx.reply*` from a callback query goes to the chat of the tapped message.
- If a handler throws, the error is logged, an apology is sent, and other updates keep flowing (`poll.on_error: "continue"` by default).

## Inline Keyboards as Data

Describe screens once; the SDK renders them, edits the message in place, adds Back buttons and answers callback queries:

```typescript
import { createBot, defineScreens } from "tsgram"

const screens = defineScreens(
  {
    root: {
      text: "🏠 Main menu",
      buttons: [
        [
          { label: "Hours", next: "hours" },
          { label: "Site", url: "https://example.com" }
        ]
      ]
    },
    hours: {
      text: "Mon–Fri 9–18",
      parent: "root",
      buttons: [{ label: "Book", action: ({ ctx }) => ctx.answerCallbackQuery({ text: "Soon!" }) }]
    }
  },
  { back: "‹ Back", footer: [{ label: "Talk to a human", url: WHATSAPP_URL }] }
)

createBot().use(screens).webhook({ bot_token, secret_token })
```

`next` is checked against the screen ids at compile time. `text`/`buttons` may be functions of the update; pass a `store` (`get/set` per chat) to make Back an undo of the last step instead of the static `parent`. Custom entry points: `command("/menu", screens.open("root"))`.

## Webhook

```typescript
const handler = createBot()
  .onMessage(({ command }) => [command("/start", ({ ctx }) => ctx.reply("Hello!"))])
  .webhook({
    bot_token: "YOUR_BOT_TOKEN",
    // Telegram echoes this back in X-Telegram-Bot-Api-Secret-Token;
    // requests without it are rejected with 403. Always set it.
    secret_token: "YOUR_WEBHOOK_SECRET"
  })

// Cloudflare Workers / Bun / Deno: a plain Request → Response function
export default { fetch: handler }

// Register the webhook once — the same secret_token is passed to set_webhook
await handler.setWebhook({ url: "https://your-app.example.com/webhook" })
```

Platforms that give you a parsed body instead of a `Request` (Express, Lambda): check the header yourself and call `handler.handleUpdate(update)`.

## Advanced: Low-Level API

Without the builder, use `runBot` / `createWebhook` directly with `on_<update_type>` handlers:

```typescript
import { runBot } from "tsgram"

runBot({
  bot_token: "YOUR_BOT_TOKEN",
  mode: "single", // or "batch" with on_batch(updates)
  on_message: [
    {
      match: ({ payload }) => !!payload.text,
      handle: ({ payload, ctx }) => ctx.reply(payload.text!)
    }
  ]
})
```

## HTTP Client: `tsgram/client`

One `execute` method covers every API method, files are encoded to `FormData` automatically, errors are typed. Use it on its own for sending notifications, managing a channel, or integrating Telegram into an existing app.

```typescript
import { makeTgBotClient } from "tsgram/client"

const client = makeTgBotClient({ bot_token: "YOUR_BOT_TOKEN" })

// Method names are snake_case, exactly as in the official docs
const message = await client.execute("send_message", {
  chat_id: 123456789,
  text: "Hello!"
})
```

### Client API

```typescript
makeTgBotClient({ bot_token, base_url?, timeout? }): TgBotClient

interface TgBotClient {
  execute(method, params, options?): Promise<Result>            // throws TgBotClientError
  executeSafe(method, params, options?): Promise<ClientResult>  // never throws
  getFile({ fileId }): Promise<TgFile>                          // download by file_id
  getFileSafe({ fileId }): Promise<ClientResult<TgFile>>
}

type ClientResult<T> = { ok: true; data: T } | { ok: false; error: ClientErrorReason }
type ClientErrorReason =
  | { _tag: "NotOkResponse"; errorCode?: number; details?: string }  // Telegram said ok:false
  | { _tag: "RequestTimeout"; timeoutMs: number }
  | { _tag: "NotJsonResponse" | "UnexpectedResponse" | "ClientInternalError" | "UnableToGetFile"; ... }
```

- **Method and parameter names** match https://core.telegram.org/bots/api in `snake_case` (`send_message`, `edit_message_text`, `answer_callback_query`). Both are autocompleted; return types are inferred.
- **Files**: pass `{ file_content: Uint8Array, file_name: string }` (or a `Blob` / `File`) wherever the API accepts `InputFile` — the client switches to multipart automatically. Files inside objects (album items in `send_media_group`, stickers, `set_my_profile_photo`) work the same way: the client uploads each as its own part and sends the `attach://…` reference. Or pass a `file_id` / URL string.
- **Message effects**: `message_effect_id` accepts an emoji key of `MESSAGE_EFFECTS` (`"🔥" | "👍" | "👎" | "❤️" | "🎉" | "💩"`) and is mapped to the real id.
- **Errors**: `execute` throws `TgBotClientError` (`error.reason` is the tagged union above); `executeSafe` returns the union — pick one style and stick to it.
- **Options**: `{ timeout }` per call; `base_url` for a self-hosted Bot API server.

### Client examples

```typescript
// Safe variant
const result = await client.executeSafe("get_chat", { chat_id: 1 })
if (!result.ok) console.error(result.error._tag)

// Upload a file
await client.execute("send_document", {
  chat_id,
  document: { file_content: new TextEncoder().encode("hi"), file_name: "hi.txt" },
  caption: "Generated on the fly"
})

// Download a file
const file = await client.getFile({ fileId })
file.content // ArrayBuffer
```

## Types: `tsgram/api`

- **Always Up-to-Date** — generated from [official Telegram docs](https://core.telegram.org/bots/api) via code generator
- **WebApp Types** — types for `Telegram.WebApp` included
- **Smart Type Mapping** — `Integer` → `number`, `True` → `boolean`, enums → union literals, etc.

```typescript
import type {
  Api,
  Update,
  Message,
  CallbackQuery,
  InlineKeyboardMarkup,
  SendMessageInput,
  WebApp
} from "tsgram/api"

// Api — one method per Bot API method, snake_case, typed input → typed result
interface Api {
  send_message(_: SendMessageInput): Message
  answer_callback_query(_: AnswerCallbackQueryInput): boolean
  // … every Bot API method
}
// Every Bot API type as an interface (Update, Message, Chat, User, …)
// <Method>Input — parameter object of each method (SendMessageInput, EditMessageTextInput, …)
// WebApp, WebAppInitData, ThemeParams, … — Telegram.WebApp (Mini Apps) surface
// verifyLoginData(...) — validate Telegram Login Widget / Mini App init data hash
```

Field names, optionality and descriptions are taken verbatim from the official docs, so anything you read at https://core.telegram.org/bots/api applies as is. `InputFile` parameters additionally accept `{ file_content: Uint8Array, file_name: string }` (used by the client for uploads).

Machine-readable versions of the same spec are published with the docs: [bot-api.json](https://tg-bot-sdk.website/bot-api.json), [mini-app.json](https://tg-bot-sdk.website/mini-app.json).

## Testing

[`@tsgram/emulator`](https://www.npmjs.com/package/@tsgram/emulator) is an in-memory Bot API: `bot.run({ client: emulator.client })` runs the same handlers with no token and no network, in unit tests and in the browser.

## Documentation

- Writing bots: **[tg-bot-sdk.website/bot-runner/writing-bots](https://tg-bot-sdk.website/bot-runner/writing-bots/)**
- Running bots (polling, webhooks, Cloudflare Workers): **[/bot-runner/running-bots](https://tg-bot-sdk.website/bot-runner/running-bots/)**
- Screens: **[/bot-runner/screens](https://tg-bot-sdk.website/bot-runner/screens/)**
- Client guide: **[/client/usage](https://tg-bot-sdk.website/client/usage/)**
- Bot API types: **[/api-types/bot-api](https://tg-bot-sdk.website/api-types/bot-api/)**, Mini Apps: [/api-types/webapp](https://tg-bot-sdk.website/api-types/webapp/)
- Reference, one page per method and type: https://tg-bot-sdk.website/api/
- How the generator works: [/api-types/how-it-works](https://tg-bot-sdk.website/api-types/how-it-works/)
- Runnable demo (Cloudflare Worker + GitHub Actions deploy): [`apps/example/`](https://github.com/kondaurovDev/tg-bot-sdk/tree/main/apps/example), live as [@effect_ak_bot](https://t.me/effect_ak_bot)
- For LLMs / coding agents: https://tg-bot-sdk.website/llms.txt

## License

MIT
