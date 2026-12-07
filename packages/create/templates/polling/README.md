# {{name}}

A Telegram bot in TypeScript, built with [tsgram](https://tg-bot-sdk.website).

## Run it

1. Create a bot with [@BotFather](https://t.me/BotFather) and put its token in `.env`:

   ```
   BOT_TOKEN=123456:ABC...
   ```

2. Start it:

   ```bash
   npm run dev
   ```

   The bot uses long polling, so it works from your laptop: no public URL, no
   SSL, no tunnels. `dev` restarts it when a file changes; `start` runs it once.

## Test it

```bash
npm test
```

The test runs the bot against [`@tsgram/emulator`](https://tg-bot-sdk.website/bot-runner/testing-bots/),
an in-memory Bot API: no token, no network. It acts as the user
(`sendMessage`, `tapButton`, …) and waits for the bot's replies.

## Where things are

- `src/bot.ts` — what the bot does
- `src/main.ts` — runs it with the token from `.env`
- `test/bot.test.ts` — the test on the emulator

Next: [Writing Bots](https://tg-bot-sdk.website/bot-runner/writing-bots/),
[Running Bots](https://tg-bot-sdk.website/bot-runner/running-bots/) (webhooks,
deployment), the [playground](https://tg-bot-sdk.website/playground/).
