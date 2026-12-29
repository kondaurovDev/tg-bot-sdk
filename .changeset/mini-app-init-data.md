---
"tsgram": minor
---

Mini Apps on the server and on the page, in `tsgram/api`:

- `verifyInitData({ initData, botToken, maxAge? })` checks the launch data a Mini App sent against the bot token and returns it parsed, or the reason it was refused (`missing-hash`, `bad-signature`, `expired`, `malformed`).
- `signInitData({ botToken, data })` signs launch data the way Telegram does, for tests and local development.
- `getWebApp()` returns the typed `Telegram.WebApp`, or `undefined` where there is none; `window.Telegram.WebApp` is now typed as well.
