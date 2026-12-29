import type { Update } from "~/api/index"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { createBot, type Bot } from "~/bot/bot-builder"

const TOKEN = "TEST_TOKEN"
const silentLogger = { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} }
const chat = { id: 99, type: "private" } as const

const message = (fields: object): Update => ({
  update_id: 1,
  message: { chat, date: 0, message_id: 1, ...fields }
})

const tap = (data: string): Update => ({
  update_id: 2,
  callback_query: {
    id: "cb",
    from: { id: 1, is_bot: false, first_name: "A" },
    chat_instance: "x",
    data,
    message: { chat, date: 0, message_id: 1 }
  }
})

describe("helpers that hand the handler what they matched on", () => {
  // vi.spyOn(global, "fetch") returns a heavily overloaded type — keep it loose.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let fetchSpy: any

  beforeEach(() => {
    fetchSpy = vi
      .spyOn(global, "fetch")
      .mockImplementation(
        async () => new Response(JSON.stringify({ ok: true, result: true }), { status: 200 })
      )
  })
  afterEach(() => fetchSpy.mockRestore())

  /** Sends the update and returns the texts the bot sent. */
  const texts = async (bot: Bot, update: Update): Promise<string[]> => {
    fetchSpy.mockClear()
    const handler = bot.webhook({ bot_token: TOKEN, logger: silentLogger })
    await handler(
      new Request("https://example.test/webhook", { method: "POST", body: JSON.stringify(update) })
    )
    return fetchSpy.mock.calls.flatMap(([, init]: [string, RequestInit]) => {
      const text = init.body instanceof FormData ? init.body.get("text") : null
      return typeof text === "string" ? [text] : []
    })
  }

  const payment = {
    currency: "XTR",
    total_amount: 50,
    invoice_payload: "pack-1",
    telegram_payment_charge_id: "t",
    provider_payment_charge_id: "p"
  }

  it("has: matches a message carrying the field, which the handler reads without a check", async () => {
    const bot = createBot().onMessage(({ has, fallback }) => [
      has("successful_payment", ({ payload, ctx }) =>
        // No `?.`: the field is not optional here
        ctx.reply(`paid ${payload.successful_payment.total_amount}`)
      ),
      fallback(({ ctx }) => ctx.reply("something else"))
    ])
    expect(await texts(bot, message({ successful_payment: payment }))).toEqual(["paid 50"])
    expect(await texts(bot, message({ text: "hi" }))).toEqual(["something else"])
  })

  it("photo, document and text give the handler their field as present", async () => {
    const bot = createBot().onMessage(({ photo, text }) => [
      photo(({ payload, ctx }) => ctx.reply(`photo ${payload.photo.length}`)),
      text(({ payload, ctx }) => ctx.reply(payload.text.toUpperCase()))
    ])
    const sizes = [{ file_id: "a", file_unique_id: "u", width: 1, height: 1 }]
    expect(await texts(bot, message({ photo: sizes }))).toEqual(["photo 1"])
    expect(await texts(bot, message({ text: "hi" }))).toEqual(["HI"])
    // An empty text is no text
    expect(await texts(bot, message({ text: "" }))).toEqual([])
  })

  it("prefix: matches data by its start and hands over the rest", async () => {
    const bot = createBot().onCallbackQuery(({ prefix, fallback }) => [
      prefix("buy:", ({ rest, ctx }) => ctx.reply(`buying ${rest}`)),
      fallback(({ ctx }) => ctx.reply("other"))
    ])
    expect(await texts(bot, tap("buy:42:blue"))).toEqual(["buying 42:blue"])
    expect(await texts(bot, tap("buy:"))).toEqual(["buying "])
    expect(await texts(bot, tap("sell:42"))).toEqual(["other"])
  })

  it("prefix: works for requests from a widget too", async () => {
    const bot = createBot().onWidgetQuery(({ prefix }) => [
      prefix("vote:", ({ rest, ctx }) => ctx.reply(`voted ${rest}`))
    ])
    const update: Update = {
      update_id: 3,
      widget_query: {
        id: "wq",
        from: { id: 1, is_bot: false, first_name: "A" },
        chat,
        message_id: 1,
        chat_instance: "x",
        type: { type: "data" },
        data: "vote:yes"
      }
    }
    expect(await texts(bot, update)).toEqual(["voted yes"])
  })
})
