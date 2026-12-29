---
"tsgram": minor
---

More of what every bot ends up writing:

- `tsgram/client`: `tgHtml` builds an HTML message with every value escaped; `rawHtml` marks markup to put in as it is; `escapeHtml` is the function underneath.
- `tsgram/client`: `applyBotProfile(client, { name, description, short_description, commands, photo })` brings the bot's profile in line with the code, writing only what differs, and returns what it changed.
- `tsgram`: `has(field, handler)` in `onMessage` matches a message carrying any field of `Message` and hands the handler a message where that field is present. `text`, `photo`, `document` and `sticker` narrow their field the same way.
- `tsgram`: `prefix(start, handler)` in `onCallbackQuery`, `onWidgetQuery` and `onSharedWidgetQuery` matches `data` by its beginning and gives the handler the remainder as `rest`.
