# {{name}}

A Telegram bot in TypeScript on Cloudflare Workers, built with
[tsgram](https://tg-bot-sdk.website). Telegram delivers updates to the Worker
by webhook; the Worker answers them.

## Test it

```bash
npm test
```

The tests run the bot against [`@tsgram/emulator`](https://tg-bot-sdk.website/bot-runner/testing-bots/),
an in-memory Bot API: no token, no network. They also check that a webhook
call without the secret is refused.

## Run it locally

`.dev.vars` holds the local secrets: `BOT_TOKEN` (from
[@BotFather](https://t.me/BotFather)) and `WEBHOOK_SECRET` (already
generated). `npm run dev` starts the Worker on `http://localhost:8787`.
Telegram cannot reach your laptop, so to talk to the bot from Telegram,
deploy it.

## Deploy it

1. Give the Worker its secrets (the same `WEBHOOK_SECRET` as in `.dev.vars`,
   or a new one: `openssl rand -hex 32`):

   ```bash
   npx wrangler secret put BOT_TOKEN
   npx wrangler secret put WEBHOOK_SECRET
   ```

2. Deploy:

   ```bash
   npm run deploy
   ```

3. Once, tell Telegram where the Worker is:

   ```bash
   curl -H "X-Telegram-Bot-Api-Secret-Token: <WEBHOOK_SECRET>" https://{{name}}.<your-subdomain>.workers.dev/setup
   ```

Open the bot in Telegram and send `/start`.

## Where things are

- `src/bot.ts` — what the bot does
- `src/worker.ts` — the Worker: `/webhook` for Telegram, `/setup` to register it
- `test/bot.test.ts` — the tests on the emulator

Next: [Writing Bots](https://tg-bot-sdk.website/bot-runner/writing-bots/),
[Running Bots](https://tg-bot-sdk.website/bot-runner/running-bots/), the
[playground](https://tg-bot-sdk.website/playground/).
