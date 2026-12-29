import type { Message, Update } from "~/api/index"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { createBot, type Bot } from "~/bot/bot-builder"

const TOKEN = "TEST_TOKEN"
const silentLogger = { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} }

const message = (text: string, entities?: Message["entities"]): Update => ({
  update_id: 1,
  message: {
    chat: { id: 99, type: "private" },
    date: 0,
    message_id: 1,
    text,
    ...(entities ? { entities } : {})
  }
})

const command = (text: string, length = text.split(" ")[0]!.length): Update =>
  message(text, [{ type: "bot_command", offset: 0, length }])

const tap = (data: string): Update => ({
  update_id: 2,
  callback_query: {
    id: "cb",
    from: { id: 1, is_bot: false, first_name: "A" },
    chat_instance: "x",
    data,
    message: { chat: { id: 99, type: "private" }, date: 0, message_id: 1 }
  }
})

describe("what the bot sends, as the handlers of a webhook see it", () => {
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

  /** Sends the update and returns the calls made, as `[method, fields]`. */
  const calls = async (bot: Bot, update: Update) => {
    const handler = bot.webhook({ bot_token: TOKEN, logger: silentLogger })
    await handler(
      new Request("https://example.test/webhook", { method: "POST", body: JSON.stringify(update) })
    )
    return fetchSpy.mock.calls.map(([url, init]: [string, RequestInit]) => {
      const fields: Record<string, string> = {}
      if (init.body instanceof FormData) {
        init.body.forEach((value, key) => {
          if (typeof value === "string") fields[key] = value
        })
      }
      return [url.split("/").at(-1), fields] as const
    })
  }

  describe("ctx.commandArgs", () => {
    const echo = () =>
      createBot().onMessage(({ fallback }) => [
        fallback(({ ctx }) => ctx.reply(`${ctx.command}|${ctx.commandArgs}`))
      ])

    it("is the text after the command: what a deep link carries", async () => {
      expect(await calls(echo(), command("/start ref_42"))).toEqual([
        ["sendMessage", { chat_id: "99", text: "/start|ref_42" }]
      ])
    })

    it("keeps everything after the command, trimmed, past a bot mention", async () => {
      const [[, fields]] = await calls(echo(), command("/Note@my_bot   buy milk  today "))
      expect(fields.text).toBe("/note|buy milk  today")
    })

    it("is undefined when nothing follows, and when the message is not a command", async () => {
      const [[, bare]] = await calls(echo(), command("/start"))
      expect(bare.text).toBe("/start|undefined")
      fetchSpy.mockClear()
      const [[, plain]] = await calls(echo(), message("hello /start ref"))
      expect(plain.text).toBe("undefined|undefined")
    })
  })

  describe("replyDefaults", () => {
    const replyDefaults = {
      parse_mode: "HTML",
      link_preview_options: { is_disabled: true },
      disable_notification: true
    } as const

    it("go into ctx.reply, under the call's own options", async () => {
      const bot = createBot({ replyDefaults }).onMessage(({ command, fallback }) => [
        command("/md", ({ ctx }) => ctx.reply("*x*", { parse_mode: "MarkdownV2" })),
        fallback(({ ctx }) => ctx.reply("<b>x</b>"))
      ])
      expect(await calls(bot, message("hi"))).toEqual([
        [
          "sendMessage",
          {
            chat_id: "99",
            text: "<b>x</b>",
            parse_mode: "HTML",
            link_preview_options: '{"is_disabled":true}',
            disable_notification: "true"
          }
        ]
      ])
      fetchSpy.mockClear()
      const [[, own]] = await calls(bot, command("/md"))
      expect(own).toMatchObject({ parse_mode: "MarkdownV2", disable_notification: "true" })
    })

    it("give an edit its parse mode and link previews, nothing else", async () => {
      const bot = createBot({ replyDefaults }).onCallback("next", ({ ctx }) =>
        ctx.editMessageText("<i>next</i>")
      )
      const sent = await calls(bot, tap("next"))
      expect(sent.at(-1)).toEqual([
        "editMessageText",
        {
          chat_id: "99",
          message_id: "1",
          text: "<i>next</i>",
          parse_mode: "HTML",
          link_preview_options: '{"is_disabled":true}'
        }
      ])
    })

    it("give a photo its caption's parse mode, and no link previews", async () => {
      const bot = createBot({ replyDefaults }).onText(({ ctx }) =>
        ctx.replyWithPhoto("file-id", { caption: "<b>c</b>" })
      )
      expect(await calls(bot, message("hi"))).toEqual([
        [
          "sendPhoto",
          {
            chat_id: "99",
            photo: "file-id",
            caption: "<b>c</b>",
            parse_mode: "HTML",
            disable_notification: "true"
          }
        ]
      ])
    })

    it("leave ctx.call alone, and a bot without them unchanged", async () => {
      const exact = createBot({ replyDefaults }).onText(({ ctx, payload }) =>
        ctx.call("send_message", { chat_id: payload.chat.id, text: "raw" })
      )
      expect(await calls(exact, message("hi"))).toEqual([
        ["sendMessage", { chat_id: "99", text: "raw" }]
      ])
      fetchSpy.mockClear()
      const plain = createBot().onText(({ ctx }) => ctx.reply("plain"))
      expect(await calls(plain, message("hi"))).toEqual([
        ["sendMessage", { chat_id: "99", text: "plain" }]
      ])
    })

    it("reach the handlers a plugin registers", async () => {
      const plugin = (bot: Bot) => bot.onText(({ ctx }) => ctx.reply("from a plugin"))
      const [[, fields]] = await calls(createBot({ replyDefaults }).use(plugin), message("hi"))
      expect(fields.parse_mode).toBe("HTML")
    })
  })
})
