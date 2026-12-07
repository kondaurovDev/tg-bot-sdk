import { SECRET_TOKEN_HEADER } from "tsgram"

import { bot } from "./bot"

export interface Env {
  /** From @BotFather: `wrangler secret put BOT_TOKEN`. */
  BOT_TOKEN: string
  /** Any 1–256 characters of A-Z, a-z, 0-9, _ and -: `wrangler secret put WEBHOOK_SECRET`. */
  WEBHOOK_SECRET: string
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // Secrets come from `env`, so the handler is built per request; that is
    // cheap, nothing is opened until an update arrives
    const webhook = bot.webhook({
      bot_token: env.BOT_TOKEN,
      // Telegram sends it back on every delivery; a request without it gets 403
      secret_token: env.WEBHOOK_SECRET
    })

    const url = new URL(request.url)

    // POST /webhook: the updates from Telegram
    if (request.method === "POST" && url.pathname === "/webhook") {
      return webhook(request)
    }

    // GET /setup, once after the first deploy: tells Telegram where to send
    // updates. Protected by the same secret
    if (request.method === "GET" && url.pathname === "/setup") {
      if (request.headers.get(SECRET_TOKEN_HEADER) !== env.WEBHOOK_SECRET) {
        return new Response("forbidden", { status: 403 })
      }
      await webhook.setWebhook({ url: `${url.origin}/webhook` })
      return new Response("webhook registered")
    }

    return new Response("not found", { status: 404 })
  }
}
