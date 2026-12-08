# tsgram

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
