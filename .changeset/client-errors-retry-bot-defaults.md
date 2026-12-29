---
"tsgram": minor
---

Less to write around the client and the framework:

- `tsgram/client`: `describeClientError`, `clientErrorStatus` and `isRetryableError` read a failed call; a flood-control error carries `retryAfter` (seconds), a non-JSON answer its HTTP `status`.
- `tsgram/client`: opt-in retries, `makeTgBotClient({ retry: { attempts, max_wait? } })` or per call. Only an answer of 429 (after the `retry_after` Telegram names) or 5xx is repeated, never a timeout or a dropped connection.
- `tsgram`: `ctx.commandArgs` is the text after the command, which is what a `?start=` deep link carries.
- `tsgram`: `createBot({ replyDefaults })` sets `parse_mode`, `link_preview_options`, `disable_notification` and `protect_content` once for what the handlers send through `ctx`; a call's own options win.

`TgBotClient["config"]` is now `Required<Omit<TgClientConfig, "retry">>`: the same three fields as before.
