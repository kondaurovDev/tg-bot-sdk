---
title: Mini App Types
description: TypeScript types for Telegram Mini Apps (Telegram.WebApp)
---

[Telegram Mini Apps](https://core.telegram.org/bots/webapps) run inside Telegram and talk to the client through the global `Telegram.WebApp` object. Telegram documents it only as an HTML page — `tsgram/api` turns that page into TypeScript types using the same [code generation pipeline](/api-types/how-it-works/) as the Bot API types.

## Installation

```bash
npm install tsgram
```

## Usage

`getWebApp()` returns the typed `Telegram.WebApp` object, with autocomplete for the entire API — buttons, cloud storage, haptics, popups, themes. It is `undefined` on a page that did not load `telegram-web-app.js`, and on the server:

```typescript
import { getWebApp } from "tsgram/api"

const app = getWebApp()
if (!app) throw new Error("telegram-web-app.js is not loaded")
app.ready()

// Main button
app.MainButton.setText("Submit")
app.MainButton.onClick(() => {
  app.sendData(JSON.stringify({ action: "submit" }))
})
app.MainButton.show()

// Cloud storage
app.CloudStorage.setItem("key1", "some data", (error) => {
  if (error == null) {
    console.log("Saved!")
  }
})
```

`window.Telegram.WebApp` is typed as well, so the object can be read directly. The script defines it in any browser: outside Telegram its `initData` is an empty string.

## Knowing who opened the app

`initDataUnsafe` on the page is whatever the page says it is. A server learns who opened the Mini App only from `initData`, the string Telegram signed with the bot token. Send it with each request and check it with `verifyInitData`:

```typescript
// The page
import { getWebApp } from "tsgram/api"

await fetch("/api/me", {
  headers: { "x-telegram-init-data": getWebApp()?.initData ?? "" }
})
```

```typescript
// The server
import { verifyInitData } from "tsgram/api"

const launch = await verifyInitData({
  initData: request.headers.get("x-telegram-init-data") ?? "",
  botToken: env.BOT_TOKEN
})
if (!launch.ok) return new Response(launch.reason, { status: 401 })

const userId = launch.data.user?.id
```

The result is the parsed `WebAppInitData`, or the reason it was refused:

| `reason`        | Meaning                                                       |
| --------------- | ------------------------------------------------------------- |
| `missing-hash`  | Not launch data: an empty string, a page opened in a browser  |
| `bad-signature` | Forged, changed after signing, or signed for another bot      |
| `expired`       | Signed longer ago than `maxAge` (seconds; a day by default)   |
| `malformed`     | Signed by Telegram, but a field is not what the docs describe |

The string is a bearer credential until it expires, so set `maxAge` as short as the app allows. It runs on the Web Crypto API: Node.js, Deno, Bun and edge runtimes.

### In tests

`signInitData` signs launch data the way Telegram does, for testing a server that verifies it, or for opening the page outside Telegram during development:

```typescript
import { signInitData } from "tsgram/api"

const initData = await signInitData({
  botToken: "123456:TEST",
  data: { user: { id: 42, first_name: "Ann" } }
})
```

Whoever holds the bot token can sign any user: it never belongs in a page.

For details on how Mini App types are extracted from the HTML documentation, see [Code Generator → Mini App Extraction](/api-types/how-it-works/#mini-app-extraction).
