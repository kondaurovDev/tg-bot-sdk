/**
 * Every demo bot, run against the in-memory emulator: the demo cannot break
 * silently when the SDK changes, and each test doubles as an example of
 * testing a bot without a token.
 */
import { makeTgBotEmulator } from "@tsgram/emulator"
import type { Bot } from "tsgram"
import { readFileSync } from "node:fs"
import { deflateSync } from "node:zlib"
import { describe, expect, it } from "vitest"

import file from "../src/bots/file"
import {
  featuresBlocks,
  idMessage,
  isHomeUpdate,
  isServiceEcho,
  makeHomeBot,
  snippetResults,
  SNIPPETS
} from "../src/bots/home"
import inspector, { inspect, JSON_LIMIT } from "../src/bots/inspector"
import menu from "../src/bots/menu"
import { demos } from "../src/bots/registry"
import { applyBotProfile, BOT_PROFILE } from "../src/profile"
import { ANSWERS, answerFor, makeStreamBot } from "../src/bots/stream"
import tictactoe, { NEW_GAME, play, PLAYGROUND_URL, WIDGET_HTML } from "../src/bots/tictactoe"

const silentLogger = { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} }

/** Run `bot` against a fresh emulator for the duration of `use`. */
const withBot = async (
  bot: Bot,
  use: (emulator: ReturnType<typeof makeTgBotEmulator>) => Promise<void>
) => {
  const emulator = makeTgBotEmulator()
  const instance = await bot.run({ client: emulator.client, logger: silentLogger })
  try {
    await use(emulator)
  } finally {
    instance.stop()
  }
}

describe("registry", () => {
  it("every demo has a title, a description, a prompt and a bot", () => {
    for (const demo of Object.values(demos)) {
      expect(demo.title).not.toBe("")
      expect(demo.description).not.toBe("")
      expect(demo.prompt).not.toBe("")
      expect(typeof demo.bot.run).toBe("function")
    }
  })
})

describe("tic-tac-toe", () => {
  it("the widget fits Telegram's limits: 32 KB of HTML, 4 KB after zlib level 9", () => {
    expect(Buffer.byteLength(WIDGET_HTML)).toBeLessThanOrEqual(32768)
    expect(deflateSync(WIDGET_HTML, { level: 9 }).length).toBeLessThanOrEqual(4096)
  })

  it("plays a move and answers with the bot's move", () => {
    expect(play("n")).toBe(NEW_GAME)
    // You take the center, the bot takes a corner
    expect(play("m4---------")).toBe("o---x----p")
  })

  it("you can win, and so can the bot", () => {
    expect(play("m2xx-oo----")).toBe("xxxoo----x")
    // You ignore the bot's open column: it completes 1-4-7
    expect(play("m8xo-xo----")).toBe("xo-xo--oxo")
  })

  it("refuses illegal requests", () => {
    expect(play("m0x--------")).toBeUndefined() // occupied
    expect(play("m5xxxoo----")).toBeUndefined() // game over
    expect(play("m5xx-------")).toBeUndefined() // impossible board
    expect(play("hello")).toBeUndefined()
  })

  it("sends the widget and plays through it", () =>
    withBot(tictactoe, async (emulator) => {
      emulator.sendMessage("let's play")
      const message = await emulator.nextBotMessage()
      expect(message.widget?.chat_data).toBe(NEW_GAME)

      const saved = emulator.nextEvent((e) => e.type === "widget_data_changed")
      const outcome = await emulator.widgetRequest(message.message_id, "m4---------")
      expect(outcome).toEqual({ ok: true, result: "o---x----p" })
      await saved
      expect(emulator.messages.at(-1)?.widget?.chat_data).toBe("o---x----p")

      expect(await emulator.widgetRequest(message.message_id, "m4o---x----")).toEqual({
        ok: true,
        result: "invalid move"
      })
    }))
})

describe("tic-tac-toe when Telegram refuses widgets", () => {
  it("says so and points to the playground instead of staying silent", async () => {
    const emulator = makeTgBotEmulator()
    // The client as Telegram answered on 2026-11-13: send_widget refused
    const refusing: typeof emulator.client = {
      ...emulator.client,
      executeSafe: (method, input) =>
        method === "send_widget"
          ? Promise.resolve({
              ok: false,
              error: {
                _tag: "NotOkResponse",
                errorCode: 400,
                details: "Bad Request: INPUT_MEDIA_WIDGET_NOT_ALLOWED"
              }
            })
          : emulator.client.executeSafe(method, input)
    }
    const instance = await tictactoe.run({ client: refusing, logger: silentLogger })
    try {
      emulator.sendMessage("let's play")
      const reply = await emulator.nextBotMessage()
      expect(reply.widget).toBeUndefined()
      expect(reply.text).toContain("INPUT_MEDIA_WIDGET_NOT_ALLOWED")
      expect(reply.text).toContain(PLAYGROUND_URL)
    } finally {
      instance.stop()
    }
  })
})

describe("streaming", () => {
  it("picks a fixed answer by keyword", () => {
    expect(answerFor("How do I TEST my bot?")).toBe(ANSWERS.find((a) => a.match.test("test"))?.text)
    expect(answerFor("hello")).toMatch(/Ask about one of them/)
  })

  it("streams drafts, then sends the whole answer", () =>
    withBot(makeStreamBot({ interval_ms: 0 }), async (emulator) => {
      let drafts = 0
      emulator.subscribe((e) => {
        if (e.type === "draft") drafts++
      })
      emulator.sendMessage("tell me about webhooks")
      const message = await emulator.nextBotMessage()
      expect(message.text).toBe(answerFor("webhooks"))
      expect(drafts).toBeGreaterThan(1)
    }))
})

describe("menu", () => {
  it("opens the main menu and navigates in place", () =>
    withBot(menu, async (emulator) => {
      emulator.sendMessage("/start")
      const root = await emulator.nextBotMessage()
      const services = root.reply_markup?.inline_keyboard
        .flat()
        .find((b) => b.text.includes("Services"))
      expect(services?.callback_data).toBeDefined()

      const edited = emulator.nextEvent((e) => e.type === "message_edited")
      emulator.tapButton(services!.callback_data!)
      await edited
      expect(emulator.messages.find((m) => m.message_id === root.message_id)?.text).toMatch(
        /Services/
      )
    }))
})

describe("file", () => {
  it("turns a text into a file with the same bytes", () =>
    withBot(file, async (emulator) => {
      emulator.sendMessage("hello file")
      const message = await emulator.nextBotMessage()
      const downloaded = await emulator.client.getFile({ fileId: message.document!.file_id })
      expect(new TextDecoder().decode(downloaded.content)).toBe("hello file")
    }))
})

describe("inspector", () => {
  it("replies with the message as Telegram sent it", () =>
    withBot(inspector, async (emulator) => {
      emulator.sendMessage("what am <i> made of?")
      const reply = await emulator.nextBotMessage()
      expect(reply.entities?.[0]).toMatchObject({ type: "pre", language: "json" })
      expect(JSON.parse(reply.text!)).toMatchObject({
        text: "what am <i> made of?",
        chat: { id: emulator.chat.id },
        from: { id: emulator.user.id }
      })
    }))

  it("cuts a long payload to what one message holds, never through an emoji", () => {
    // The JSON's opening is 13 characters, so an even limit falls inside an emoji
    const html = inspect({ text: "🎲".repeat(JSON_LIMIT) })
    expect(html).toMatch(/… \d+ more characters$/)
    expect(html.isWellFormed()).toBe(true)
    expect(html.replace(/<[^>]+>/g, "").length).toBeLessThanOrEqual(4096)
    expect(inspect({ text: "short" })).not.toContain("more characters")
  })
})

describe("home", () => {
  const memory = new Map<number, string>()
  const home = makeHomeBot({
    get: async (chatId) => memory.get(chatId) ?? null,
    set: async (chatId, mode) => void memory.set(chatId, mode)
  })

  it("answers /features with a rich message", () =>
    withBot(home, async (emulator) => {
      emulator.sendMessage("/features")
      const message = await emulator.nextBotMessage()
      expect(message.rich_message?.blocks).toHaveLength(featuresBlocks.length)
    }))

  it("a demo's own command switches to it and says what to do next", () =>
    withBot(home, async (emulator) => {
      emulator.sendMessage("/inspector")
      const reply = await emulator.nextBotMessage()
      expect(memory.get(emulator.chat.id)).toBe("inspector")
      expect(reply.text).toContain(`${demos["inspector"]!.title} is active.`)
      expect(reply.text).toContain(demos["inspector"]!.prompt)
    }))

  it("a deep link (/start <demo>) opens the demo instead of the welcome", () =>
    withBot(home, async (emulator) => {
      emulator.sendMessage("/start stream")
      const linked = await emulator.nextBotMessage()
      expect(memory.get(emulator.chat.id)).toBe("stream")
      expect(linked.text).toContain(demos["stream"]!.prompt)

      // A payload that names no demo is an ordinary /start
      emulator.sendMessage("/start toString")
      const welcome = await emulator.nextBotMessage()
      expect(welcome.text).toMatch(/^Welcome!/)
      expect(memory.get(emulator.chat.id)).toBe("stream")
    }))

  it('every demo has a command: in the welcome, in the "/" menu, routed to the home bot', () =>
    withBot(home, async (emulator) => {
      emulator.sendMessage("/start")
      const welcome = await emulator.nextBotMessage()
      for (const [id, demo] of Object.entries(demos)) {
        expect(welcome.text).toContain(`/${id} — ${demo.title}`)
        expect(BOT_PROFILE.commands.map((c) => c.command)).toContain(id)
        expect(
          isHomeUpdate({
            update_id: 1,
            message: {
              message_id: 1,
              date: 0,
              chat: { id: 1, type: "private" },
              text: `/${id}`,
              entities: [{ type: "bot_command", offset: 0, length: id.length + 1 }]
            }
          })
        ).toBe(true)
      }
    }))

  it("answers /id with the chat's id and the sender's", () =>
    withBot(home, async (emulator) => {
      emulator.sendMessage("/id")
      const reply = await emulator.nextBotMessage()
      expect(reply.text).toContain(`Chat ID: ${emulator.chat.id} (private)`)
      expect(reply.text).toContain(`Your user ID: ${emulator.user.id}`)
    }))

  it("/id names the topic in a forum, and the group's id, not the sender's", () => {
    const text = idMessage({
      message_id: 1,
      date: 0,
      chat: { id: -1001234567890, type: "supergroup", title: "Team" },
      from: { id: 42, is_bot: false, first_name: "A" },
      message_thread_id: 7,
      is_topic_message: true
    })
    expect(text).toContain("<code>-1001234567890</code> (supergroup)")
    expect(text).toContain("<code>42</code>")
    expect(text).toContain("<b>Topic ID:</b> <code>7</code>")
  })

  it("a home command addressed to the bot in a group is still a home update", () => {
    const text = "/id@effect_ak_bot"
    expect(
      isHomeUpdate({
        update_id: 1,
        message: {
          message_id: 1,
          date: 0,
          chat: { id: -1, type: "group", title: "Team" },
          text,
          entities: [{ type: "bot_command", offset: 0, length: text.length }]
        }
      })
    ).toBe(true)
  })

  it("the service message of the bot's own pin is nobody's message to answer", () => {
    const bot = { id: 7, is_bot: true, first_name: "Demo" }
    const chat = { id: 42, type: "private" as const }
    const pinned = { message_id: 1, date: 0, chat, from: bot, text: "pin me" }
    expect(
      isServiceEcho({
        update_id: 1,
        message: { message_id: 2, date: 0, chat, from: bot, pinned_message: pinned }
      })
    ).toBe(true)
    expect(
      isServiceEcho({
        update_id: 2,
        message: {
          message_id: 3,
          date: 0,
          chat,
          from: { id: 42, is_bot: false, first_name: "A" },
          text: "hello"
        }
      })
    ).toBe(false)
  })

  it("answers inline queries with matching snippets", () =>
    withBot(home, async (emulator) => {
      const answered = emulator.nextEvent((e) => e.type === "inline_results")
      emulator.sendInlineQuery("widget")
      await answered
      expect(emulator.inlineResults.map((r) => ("id" in r ? r.id : ""))).toEqual(["widget"])
    }))

  it("an empty query lists every snippet; inline updates always go to the home bot", () => {
    expect(snippetResults("")).toHaveLength(SNIPPETS.length)
    expect(
      isHomeUpdate({
        update_id: 1,
        inline_query: {
          id: "q",
          from: { id: 1, is_bot: false, first_name: "A" },
          query: "",
          offset: ""
        }
      })
    ).toBe(true)
  })
})

describe("bot profile", () => {
  it("fits Telegram's limits", () => {
    expect(BOT_PROFILE.short_description.length).toBeLessThanOrEqual(120)
    expect(BOT_PROFILE.description.length).toBeLessThanOrEqual(512)
    expect(BOT_PROFILE.commands.length).toBeLessThanOrEqual(100)
    for (const { command, description } of BOT_PROFILE.commands) {
      expect(command).toMatch(/^[a-z0-9_]{1,32}$/)
      expect(description.length).toBeLessThanOrEqual(256)
    }
  })

  it("is applied once, and a second deploy changes nothing", async () => {
    const emulator = makeTgBotEmulator()
    expect(await applyBotProfile(emulator.client)).toEqual([
      "description",
      "short_description",
      "commands"
    ])
    expect(await emulator.client.execute("get_my_commands", {})).toEqual(BOT_PROFILE.commands)
    expect(await applyBotProfile(emulator.client)).toEqual([])
  })

  it("uploads the photo only while the bot has none", async () => {
    const emulator = makeTgBotEmulator()
    const photo = new Uint8Array(readFileSync(new URL("../assets/avatar.jpg", import.meta.url)))
    expect(await applyBotProfile(emulator.client, { photo })).toContain("photo")
    expect(await applyBotProfile(emulator.client, { photo })).toEqual([])

    const { photos } = await emulator.client.execute("get_user_profile_photos", {
      user_id: emulator.bot.id
    })
    const file = await emulator.client.getFile({ fileId: photos[0]![0]!.file_id })
    expect(file.content.byteLength).toBe(photo.byteLength)
  })
})
