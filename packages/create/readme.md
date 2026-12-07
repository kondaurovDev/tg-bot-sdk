# @tsgram/create

Create a Telegram bot in TypeScript with [tsgram](https://tg-bot-sdk.website),
with a test that runs it on the in-memory Bot API emulator.

```bash
npm create @tsgram my-bot
# or: pnpm create @tsgram my-bot, yarn create @tsgram my-bot
```

It asks for the template and, optionally, the bot token from
[@BotFather](https://t.me/BotFather), then writes the project:

- **`polling`** — long polling with `tsx`: runs anywhere Node does, your
  laptop included, no public URL. The token goes to `.env`.
- **`worker`** — a Cloudflare Worker: Telegram delivers updates by webhook,
  verified with a secret token; `wrangler` runs and deploys it. The token and
  a generated webhook secret go to `.dev.vars`.

Both have `src/bot.ts` (what the bot does) and `test/bot.test.ts`, a vitest
test on [`@tsgram/emulator`](https://www.npmjs.com/package/@tsgram/emulator):
no token, no network.

## Options

```bash
npm create @tsgram my-bot -- --template worker --token 123:abc
```

| Option                  | Meaning                                         |
| ----------------------- | ----------------------------------------------- |
| `-t, --template <name>` | `polling` (default) or `worker`                 |
| `--token <token>`       | the bot token, written to the secrets file      |
| `-y, --yes`             | ask nothing: defaults for whatever is not given |

Node 20.12 or newer.
