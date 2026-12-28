/**
 * Live demo of tsgram on Cloudflare Workers.
 *
 * One Telegram bot account, several demo bots inside. The home bot
 * (`bots/home.ts`) handles /start, /source, /install, /features and the /demo
 * menu; every other update is routed to the demo the chat picked. The choice
 * is stored in KV per chat.
 *
 * Routes:
 *   POST /webhook — Telegram updates (secret token verified)
 *   GET  /setup   — registers the webhook once (protected by the same secret)
 *   GET  /        — health check
 */
import { extractUpdate, parseWebhookRequest, resolveChatId, SECRET_TOKEN_HEADER } from "tsgram"
import { makeTgBotClient } from "tsgram/client"
import type { WebhookHandler } from "tsgram"
import type { Update } from "tsgram/api"

import { makeHomeBot, isHomeUpdate, isServiceEcho, SOURCE_URL } from "./bots/home"
import { applyBotProfile } from "./profile"
import avatar from "../assets/avatar.jpg"
import type { ModeStore } from "./bots/home"
import { demos, DEFAULT_DEMO } from "./bots/registry"

// --- env ---------------------------------------------------------------------

interface KVNamespace {
  get(key: string): Promise<string | null>
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>
}

interface Env {
  BOT_TOKEN: string
  WEBHOOK_SECRET: string
  STATE: KVNamespace
}

// --- runtime (built once per isolate) ---------------------------------------

interface Runtime {
  store: ModeStore
  home: WebhookHandler
  handlers: Record<string, WebhookHandler>
}

let runtime: Runtime | undefined

const MODE_TTL_SECONDS = 30 * 24 * 60 * 60

const buildRuntime = (env: Env): Runtime => {
  const webhookConfig = { bot_token: env.BOT_TOKEN, secret_token: env.WEBHOOK_SECRET }

  // Active demo per chat. Entries expire after 30 days of inactivity so the
  // namespace does not accumulate stale chats; the default demo kicks in then.
  const store: ModeStore = {
    get: (chatId) => env.STATE.get(`chat:${chatId}`),
    set: (chatId, mode) =>
      env.STATE.put(`chat:${chatId}`, mode, { expirationTtl: MODE_TTL_SECONDS })
  }

  const home = makeHomeBot(store).webhook(webhookConfig)
  const handlers = Object.fromEntries(
    Object.entries(demos).map(([id, d]) => [id, d.bot.webhook(webhookConfig)])
  )

  return { store, home, handlers }
}

// --- routing -----------------------------------------------------------------

const chatIdOf = (update: Update): number | undefined => {
  const extracted = extractUpdate(update)
  return extracted ? resolveChatId(extracted.payload) : undefined
}

const dispatch = async (update: Update, rt: Runtime): Promise<void> => {
  // Nobody to answer: the demos reply to any message, a pin's service message included
  if (isServiceEcho(update)) return
  if (isHomeUpdate(update)) return rt.home.handleUpdate(update)
  const chatId = chatIdOf(update)
  const active = chatId !== undefined ? await rt.store.get(chatId) : null
  const handler = rt.handlers[active ?? DEFAULT_DEMO] ?? rt.handlers[DEFAULT_DEMO]!
  return handler.handleUpdate(update)
}

// --- worker ------------------------------------------------------------------

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    runtime ??= buildRuntime(env)
    const url = new URL(request.url)

    if (request.method === "GET" && url.pathname === "/") {
      return new Response(`tg-bot-sdk demo is running. Source: ${SOURCE_URL}`)
    }

    if (request.method === "GET" && url.pathname === "/setup") {
      if (request.headers.get(SECRET_TOKEN_HEADER) !== env.WEBHOOK_SECRET) {
        return new Response("forbidden", { status: 403 })
      }
      // Behind a local tunnel the worker sees plain http; Telegram requires https.
      const webhookUrl = `https://${url.host}/webhook`
      try {
        await runtime.home.setWebhook({
          url: webhookUrl,
          allowed_updates: ["message", "callback_query", "inline_query", "widget_query"],
          drop_pending_updates: true
        })
        // Description, short description, the "/" menu and the photo (src/profile.ts)
        const updated = await applyBotProfile(makeTgBotClient({ bot_token: env.BOT_TOKEN }), {
          photo: new Uint8Array(avatar)
        })
        const profile = updated.length > 0 ? `updated ${updated.join(", ")}` : "unchanged"
        return new Response(`webhook registered: ${webhookUrl}; profile ${profile}`)
      } catch (error) {
        console.error("set_webhook failed", error)
        const message = error instanceof Error ? error.message : String(error)
        return new Response(`set_webhook failed: ${message}`, { status: 500 })
      }
    }

    if (request.method === "POST" && url.pathname === "/webhook") {
      // Without a secret nothing here could tell Telegram from a forger.
      if (!env.WEBHOOK_SECRET) {
        return new Response("WEBHOOK_SECRET is not configured", { status: 500 })
      }
      const parsed = await parseWebhookRequest(request, env.WEBHOOK_SECRET)
      if (!parsed.ok) return new Response(parsed.reason, { status: parsed.status })
      try {
        await dispatch(parsed.update, runtime)
        return new Response("ok")
      } catch (error) {
        console.error("webhook error", error)
        return new Response("error", { status: 500 })
      }
    }

    return new Response("not found", { status: 404 })
  }
}
