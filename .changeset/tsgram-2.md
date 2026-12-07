---
"tsgram": major
"@tsgram/emulator": major
---

The SDK is now two packages instead of four, under new names. The API is unchanged: every export keeps its name and behaviour, and moving is a rename of the dependencies and the imports ([migration guide](https://tg-bot-sdk.website/getting-started/migration/)).

- `tsgram` replaces `@effect-ak/tg-bot`, `@effect-ak/tg-bot-client` and `@effect-ak/tg-bot-api`. It has three entry points: `tsgram` (the bot framework), `tsgram/client` (the HTTP client) and `tsgram/api` (the Bot API and Mini Apps types). An app gets only the entry points it imports.
- `@tsgram/emulator` replaces `@effect-ak/tg-bot-emulator` and depends on `tsgram`.
- The subpaths `@effect-ak/tg-bot/api`, `@effect-ak/tg-bot/client` and `@effect-ak/tg-bot-client/api` are `tsgram/api` and `tsgram/client`.

The old scope suggested the SDK depends on Effect. It never did: Effect is used only by the code generator at build time.
