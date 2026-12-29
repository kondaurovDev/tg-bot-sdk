# tsgram

## 2.1.0

### Minor Changes

- 72bc79d: Less to write around the client and the framework:
  
  - `tsgram/client`: `describeClientError`, `clientErrorStatus` and `isRetryableError` read a failed call; a flood-control error carries `retryAfter` (seconds), a non-JSON answer its HTTP `status`.
  - `tsgram/client`: opt-in retries, `makeTgBotClient({ retry: { attempts, max_wait? } })` or per call. Only an answer of 429 (after the `retry_after` Telegram names) or 5xx is repeated, never a timeout or a dropped connection.
  - `tsgram`: `ctx.commandArgs` is the text after the command, which is what a `?start=` deep link carries.
  - `tsgram`: `createBot({ replyDefaults })` sets `parse_mode`, `link_preview_options`, `disable_notification` and `protect_content` once for what the handlers send through `ctx`; a call's own options win.
  
  `TgBotClient["config"]` is now `Required<Omit<TgClientConfig, "retry">>`: the same three fields as before.
- 4206a7b: More of what every bot ends up writing:
  
  - `tsgram/client`: `tgHtml` builds an HTML message with every value escaped; `rawHtml` marks markup to put in as it is; `escapeHtml` is the function underneath.
  - `tsgram/client`: `applyBotProfile(client, { name, description, short_description, commands, photo })` brings the bot's profile in line with the code, writing only what differs, and returns what it changed.
  - `tsgram`: `has(field, handler)` in `onMessage` matches a message carrying any field of `Message` and hands the handler a message where that field is present. `text`, `photo`, `document` and `sticker` narrow their field the same way.
  - `tsgram`: `prefix(start, handler)` in `onCallbackQuery`, `onWidgetQuery` and `onSharedWidgetQuery` matches `data` by its beginning and gives the handler the remainder as `rest`.
- af72add: Mini Apps on the server and on the page, in `tsgram/api`:
  
  - `verifyInitData({ initData, botToken, maxAge? })` checks the launch data a Mini App sent against the bot token and returns it parsed, or the reason it was refused (`missing-hash`, `bad-signature`, `expired`, `malformed`).
  - `signInitData({ botToken, data })` signs launch data the way Telegram does, for tests and local development.
  - `getWebApp()` returns the typed `Telegram.WebApp`, or `undefined` where there is none; `window.Telegram.WebApp` is now typed as well.

## 2.0.1

### Patch Changes

- 51e2c89: Internal restructuring: the source is laid out in folders by concept and split into small functions, now held by lint. The public API and behaviour are unchanged.

## 2.0.0

### Major Changes

- 382bea3: The SDK is now two packages instead of four, under new names. The API is unchanged: every export keeps its name and behaviour, and moving is a rename of the dependencies and the imports ([migration guide](https://tg-bot-sdk.website/getting-started/migration/)).
  
  - `tsgram` replaces `@effect-ak/tg-bot`, `@effect-ak/tg-bot-client` and `@effect-ak/tg-bot-api`. It has three entry points: `tsgram` (the bot framework), `tsgram/client` (the HTTP client) and `tsgram/api` (the Bot API and Mini Apps types). An app gets only the entry points it imports.
  - `@tsgram/emulator` replaces `@effect-ak/tg-bot-emulator` and depends on `tsgram`.
  - The subpaths `@effect-ak/tg-bot/api`, `@effect-ak/tg-bot/client` and `@effect-ak/tg-bot-client/api` are `tsgram/api` and `tsgram/client`.
  
  The old scope suggested the SDK depends on Effect. It never did: Effect is used only by the code generator at build time.

## Before 2.0.0

Up to 1.14.1 this package was published as three, released together:

- `@effect-ak/tg-bot`, the bot framework, now `tsgram`: [changelog](https://github.com/kondaurovDev/tg-bot-sdk/blob/main/packages/tsgram/docs/history/tg-bot/CHANGELOG.md)
- `@effect-ak/tg-bot-client`, the HTTP client, now `tsgram/client`: [changelog](https://github.com/kondaurovDev/tg-bot-sdk/blob/main/packages/tsgram/docs/history/tg-bot-client/CHANGELOG.md)
- `@effect-ak/tg-bot-api`, the types, now `tsgram/api`: [changelog](https://github.com/kondaurovDev/tg-bot-sdk/blob/main/packages/tsgram/docs/history/tg-bot-api/CHANGELOG.md)
