---
title: Using the Client
description: Create a client, send messages, upload files, and handle errors
---

The client is a thin, type-safe wrapper over the Bot API: one `execute` method that covers every API method, automatic `FormData` encoding for file uploads, and typed errors. No runtime dependencies — just native `fetch`.

## Setup

Get a bot token from [@BotFather](https://t.me/BotFather) and create a client:

```typescript
import { makeTgBotClient } from "tsgram/client"

const client = makeTgBotClient({
  bot_token: "YOUR_BOT_TOKEN"
})
```

If you run a [self-hosted Bot API server](https://core.telegram.org/bots/api#using-a-local-bot-api-server), pass a custom base URL. You can also tune the request timeout (60 seconds by default):

```typescript
const client = makeTgBotClient({
  bot_token: "YOUR_BOT_TOKEN",
  base_url: "https://your-custom-server.com",
  timeout: 10_000 // milliseconds
})
```

All Telegram Bot API methods are available through `client.execute(method, params)`. Method names match the official API in snake_case — `send_message`, `send_photo`, `get_chat`, and so on. TypeScript will autocomplete both the method name and its parameters.

`execute` returns the API result directly and throws a `TgBotClientError` on failure. If you prefer handling errors as values, use `client.executeSafe(method, params)` — it returns a `ClientResult`, a simple `{ ok, data }` or `{ ok, error }` object. See [Errors](#errors) below for all possible error types.

Both methods accept an optional third argument with a per-call timeout and an abort signal:

```typescript
await client.execute(
  "get_updates",
  { timeout: 50 },
  {
    timeout: 60_000, // overrides the client-level timeout for this call
    signal: abortController.signal
  }
)
```

## Message Effects

You can pass an emoji directly as `message_effect_id` — the client resolves it to the correct Telegram effect ID automatically:

```typescript
const result = await client.execute("send_message", {
  chat_id: "123456789",
  text: "Message with fire effect!",
  message_effect_id: "🔥"
})
```

### Available free effects

These 6 effects are available for all bots without Telegram Premium:

| Emoji | Description  |
| ----- | ------------ |
| 🔥    | Fire         |
| 👍    | Thumbs up    |
| 👎    | Thumbs down  |
| ❤️    | Heart        |
| 🎉    | Party popper |
| 💩    | Poop         |

Telegram Premium unlocks hundreds of additional effects, but their IDs can only be obtained dynamically via the [MTProto API](https://core.telegram.org/api/effects) (`messages.getAvailableEffects`), not through the Bot API. If you have a Premium effect ID, you can still pass it as a raw string.

## Examples

### Messages

#### Basic Text Message

```typescript
// execute throws TgBotClientError on failure
const message = await client.execute("send_message", {
  chat_id: "123456789",
  text: "Hello from TypeScript!"
})

console.log("Sent message:", message.message_id)
```

With `executeSafe` the same call never throws:

```typescript
const result = await client.executeSafe("send_message", {
  chat_id: "123456789",
  text: "Hello from TypeScript!"
})

if (!result.ok) {
  console.error(result.error._tag, result.error)
  return
}

console.log("Sent message:", result.data.message_id)
```

#### Message with Formatting

```typescript
const result = await client.execute("send_message", {
  chat_id: "123456789",
  text: "*Bold* _italic_ `code`",
  parse_mode: "MarkdownV2"
})
```

In `MarkdownV2` the characters `_ * [ ] ( ) ~ > # + - = | { } . !` outside of formatting must be escaped with `\`. `parse_mode: "HTML"` (`<b>`, `<i>`, `<code>`) needs escaping only for `<`, `>` and `&`.

#### Message with Inline Keyboard

```typescript
const result = await client.execute("send_message", {
  chat_id: "123456789",
  text: "Choose an option:",
  reply_markup: {
    inline_keyboard: [
      [
        { text: "Option 1", callback_data: "opt_1" },
        { text: "Option 2", callback_data: "opt_2" }
      ]
    ]
  }
})
```

### Files

#### Sending a Document

```typescript
const result = await client.execute("send_document", {
  chat_id: "123456789",
  document: {
    file_content: new TextEncoder().encode("Hello from file!"),
    file_name: "hello.txt"
  },
  caption: "Simple text file"
})
```

#### Sending a Photo

```typescript
const result = await client.execute("send_photo", {
  chat_id: "123456789",
  photo: {
    file_content: photoBuffer,
    file_name: "image.jpg"
  },
  caption: "Check out this photo!"
})
```

A `Blob` or `File` works too: `photo: new File([bytes], "image.jpg")`.

#### Files inside objects: albums, stickers, profile photos

Some methods take files inside objects — the items of `send_media_group`, the media of `edit_message_media`, a sticker in `create_new_sticker_set`, the photo in `set_my_profile_photo`. Put the file right there; the client uploads it as its own part and sends the `attach://…` reference the Bot API expects:

```typescript
await client.execute("send_media_group", {
  chat_id: "123456789",
  media: [
    { type: "photo", media: { file_content: first, file_name: "1.jpg" } },
    { type: "photo", media: new File([second], "2.jpg"), caption: "Two new photos" }
  ]
})

await client.execute("set_my_profile_photo", {
  photo: { type: "static", photo: { file_content: avatarJpeg, file_name: "avatar.jpg" } }
})
```

### File Download

```typescript
// getFile throws TgBotClientError on failure
const file = await client.getFile({
  fileId: "AgACAgIAAxkBAAI..."
})

console.log(file.file_name)
const base64 = file.base64String()
```

The non-throwing variant is `getFileSafe`:

```typescript
const result = await client.getFileSafe({
  fileId: "AgACAgIAAxkBAAI..."
})

if (result.ok) {
  console.log(result.data.file_name)
}
```

## HTML messages

With `parse_mode: "HTML"`, a `<` or `&` in a name or in a user's text breaks the message, or worse, adds tags to it. `tgHtml` builds the text with every value escaped:

```typescript
import { tgHtml, rawHtml, escapeHtml } from "tsgram/client"

await client.execute("send_message", {
  chat_id,
  parse_mode: "HTML",
  text: tgHtml`<b>${user.first_name}</b> wrote: ${message.text}`
})
```

`null`, `undefined` and booleans render as nothing, so `${isAdmin && "admin"}` works; an array renders item by item. Markup that must go in as it is, the result of another template included, is wrapped in `rawHtml`:

```typescript
const rows = guests.map((name) => rawHtml(tgHtml`• ${name}\n`))
const text = tgHtml`<b>Guests</b>\n${rows}`
```

`escapeHtml(text)` is the function underneath, for text built another way.

:::note[Why not `html`]
Formatters (Prettier, oxfmt) take a template tagged `html` for a web page and rewrite its spaces and line breaks. In a Telegram message those are part of the text, so the tag has a name of its own.
:::

## Bot profile

What Telegram shows before anyone writes to the bot — the name, the description of an empty chat, the short description on the profile, the "/" menu — can live in the code and be applied on deploy:

```typescript
import { applyBotProfile } from "tsgram/client"

const changed = await applyBotProfile(client, {
  short_description: "Books a table in two taps",
  description: "Send /start and pick a time.",
  commands: [{ command: "start", description: "Open the menu" }]
})
// ["description", "short_description", "commands"] the first time, [] after that
```

Each value is read first and written only when it differs: Telegram rate-limits these setters, and a deploy that changes nothing changes nothing. Fields left out are not touched. `photo` is uploaded only while the bot has none, since photos cannot be compared; `language_code` applies the texts and commands to one language.

## Errors

Every failure is described by a `ClientErrorReason` — a tagged union. `execute` and `getFile` throw it wrapped in a `TgBotClientError`:

```typescript
import { TgBotClientError } from "tsgram/client"

try {
  const message = await client.execute("send_message", {
    chat_id: "123456789",
    text: "Hello!"
  })
} catch (error) {
  if (error instanceof TgBotClientError) {
    console.error(error.reason._tag, error.message)
  }
}
```

`executeSafe` and `getFileSafe` never throw — they return a `ClientResult<T>` discriminated union:

```typescript
type ClientResult<T> = { ok: true; data: T } | { ok: false; error: ClientErrorReason }
```

Check `result.error._tag` to determine what went wrong:

```typescript
if (!result.ok) {
  switch (result.error._tag) {
    case "NotOkResponse":
      console.error("API error:", result.error.errorCode, result.error.details)
      break
    case "RequestTimeout":
      console.error("Timed out after", result.error.timeoutMs, "ms")
      break
    case "UnexpectedResponse":
      console.error("Unexpected response:", result.error.response)
      break
    case "ClientInternalError":
      console.error("Internal error:", result.error.cause)
      break
    case "UnableToGetFile":
      console.error("File download error:", result.error.cause)
      break
    case "NotJsonResponse":
      console.error("Invalid JSON response:", result.error.response)
      break
    case "BotHandlerError":
      console.error("Handler failed:", result.error.cause)
      break
  }
  return
}

// result.data is fully typed
console.log(result.data.message_id)
```

### What a failure means

Three helpers read a `ClientErrorReason` so the code does not switch on tags for the common questions:

```typescript
import { clientErrorStatus, describeClientError, isRetryableError } from "tsgram/client"

const result = await client.executeSafe("send_message", { chat_id, text })
if (!result.ok) {
  console.error(describeClientError(result.error)) // "Telegram API returned an error (403): Forbidden: …"
  const status = clientErrorStatus(result.error) // 403: the user blocked the bot
  if (isRetryableError(result.error)) queueForLater() // 429 or 5xx
}
```

- `clientErrorStatus` is Telegram's `error_code`, or the HTTP status when a gateway answered with a page of its own. It is `undefined` when there was no answer.
- `isRetryableError` is true for 429 and 5xx only. A timeout or a dropped connection is not retryable: the call may have gone through, and repeating it would send the message twice.
- A flood-control answer carries the wait Telegram asks for: `result.error.retryAfter`, in seconds.

### Retries

Off by default. With `retry`, the client repeats a call Telegram refused for now: after a 429 it waits the `retry_after` Telegram named, after a 5xx it pauses 0.5 s, then 1 s, then 2 s. Nothing else is repeated.

```typescript
const client = makeTgBotClient({
  bot_token: "YOUR_BOT_TOKEN",
  retry: { attempts: 2 } // up to two more calls after the first
})

// Or for one call
await client.execute("send_message", { chat_id, text }, { retry: { attempts: 3, max_wait: 5000 } })
```

`max_wait` (milliseconds, 30 000 by default) is the longest pause the client will sit through: a longer `retry_after` comes back as the error at once. An aborted `signal` ends the wait too.

### Error types

| Tag                   | Description                                            |
| --------------------- | ------------------------------------------------------ |
| `NotOkResponse`       | Telegram API returned an error (e.g., invalid chat_id) |
| `RequestTimeout`      | Request exceeded the configured timeout                |
| `UnexpectedResponse`  | Response didn't match expected format                  |
| `ClientInternalError` | Internal error (network failure, etc.)                 |
| `UnableToGetFile`     | File download failed                                   |
| `NotJsonResponse`     | Response was not valid JSON                            |
| `BotHandlerError`     | A bot handler threw (reported by the framework only)   |
