---
title: Migrating to tsgram
description: Moving from the @effect-ak packages to tsgram 2.0 is a rename of the dependencies and the imports
---

Until 2.0 the SDK was four packages under the `@effect-ak` scope. From 2.0 it is two: `tsgram` — the bot framework, the HTTP client and the Bot API types as three entry points — and `@tsgram/emulator`. Every export keeps its name and its behaviour; only the package names and the import paths changed.

The old scope suggested the SDK depends on [Effect](https://effect.website). It never did: Effect is used only by the code generator at build time.

## 1. Replace the dependencies

```bash
npm uninstall @effect-ak/tg-bot @effect-ak/tg-bot-client @effect-ak/tg-bot-api
npm install tsgram
```

If you test with the emulator:

```bash
npm uninstall @effect-ak/tg-bot-emulator
npm install -D @tsgram/emulator
```

## 2. Rename the imports

| Before                                                                           | Now                |
| -------------------------------------------------------------------------------- | ------------------ |
| `@effect-ak/tg-bot-emulator`                                                     | `@tsgram/emulator` |
| `@effect-ak/tg-bot-api`, `@effect-ak/tg-bot/api`, `@effect-ak/tg-bot-client/api` | `tsgram/api`       |
| `@effect-ak/tg-bot-client`, `@effect-ak/tg-bot/client`                           | `tsgram/client`    |
| `@effect-ak/tg-bot`                                                              | `tsgram`           |

Replace in this order, top to bottom: `@effect-ak/tg-bot` is the beginning of every other name, so it goes last.

```typescript
// before
import { createBot } from "@effect-ak/tg-bot"
import { makeTgBotClient } from "@effect-ak/tg-bot-client"
import type { Message } from "@effect-ak/tg-bot-api"
import { makeTgBotEmulator } from "@effect-ak/tg-bot-emulator"

// now
import { createBot } from "tsgram"
import { makeTgBotClient } from "tsgram/client"
import type { Message } from "tsgram/api"
import { makeTgBotEmulator } from "@tsgram/emulator"
```

## What stays the same

- The API: `createBot`, `makeTgBotClient`, `defineScreens`, `makeTgBotEmulator` and every type are exported under the same names.
- The runtime: native `fetch`, zero dependencies, the same platforms.
- Your bundle: an app that imports only `tsgram/client` or `tsgram/api` does not get the framework.

The `@effect-ak` packages stay on npm and keep working. New Bot API versions and fixes land only in `tsgram`.
