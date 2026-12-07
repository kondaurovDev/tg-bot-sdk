/**
 * The HTTP mode against real libraries, each running its own polling loop
 * exactly as it would against Telegram: grammY and Telegraf through `serve()`
 * and their API root, grammY also through `emulator.fetch`.
 */
import { Bot, InputFile } from "grammy"
import { Telegraf } from "telegraf"
import { afterEach, describe, expect, it } from "vitest"

import { makeTgBotEmulator } from "~/emulator/emulator"
import { serve, type EmulatorServer } from "~/http/node"

const isEdit = (event: { type: string }) => event.type === "message_edited"

/**
 * In Node, grammY types its `fetch` option as node-fetch's, statics included,
 * so a standard `fetch` needs a cast: why the docs show `serve()` for grammY.
 */
type GrammyFetch = NonNullable<
  NonNullable<NonNullable<ConstructorParameters<typeof Bot>[1]>["client"]>["fetch"]
>

describe("grammY", () => {
  let bot: Bot | undefined
  let server: EmulatorServer | undefined
  afterEach(async () => {
    await bot?.stop()
    bot = undefined
    await server?.close()
    server = undefined
  })

  it("runs commands, inline keyboards and callback queries over a real port", async () => {
    const emulator = makeTgBotEmulator()
    server = await serve(emulator)
    bot = new Bot("123:abc", { client: { apiRoot: server.url } })
    bot.command("start", (ctx) =>
      ctx.reply("Pick a color", {
        reply_markup: { inline_keyboard: [[{ text: "Red", callback_data: "color:red" }]] }
      })
    )
    bot.callbackQuery(/^color:(.+)$/, async (ctx) => {
      await ctx.answerCallbackQuery("Noted")
      await ctx.editMessageText(`You picked ${ctx.match[1]}`)
    })
    bot.on("message:text", (ctx) => ctx.reply(`You said: ${ctx.message.text}`))
    void bot.start({ timeout: 1 })

    emulator.sendMessage("/start")
    expect((await emulator.nextBotMessage()).text).toBe("Pick a color")

    const edited = emulator.nextEvent(isEdit)
    emulator.tapButton("color:red")
    await edited
    expect(emulator.messages.at(-1)?.text).toBe("You picked red")

    emulator.sendMessage("hello")
    expect((await emulator.nextBotMessage()).text).toBe("You said: hello")
  })

  it("uploads a file through emulator.fetch as a multipart stream and reads it back", async () => {
    const emulator = makeTgBotEmulator()
    // oxlint-disable-next-line typescript/consistent-type-assertions -- see GrammyFetch
    const fetch = emulator.fetch as unknown as GrammyFetch
    bot = new Bot("123:abc", { client: { fetch } })
    bot.command("doc", (ctx) =>
      ctx.replyWithDocument(new InputFile(new TextEncoder().encode("grammy bytes"), "g.txt"), {
        caption: "here"
      })
    )
    void bot.start({ timeout: 1 })

    emulator.sendMessage("/doc")
    const message = await emulator.nextBotMessage()
    expect(message.caption).toBe("here")
    expect(message.document?.file_name).toBe("g.txt")

    const file = await bot.api.getFile(message.document?.file_id ?? "")
    const download = await emulator.fetch(
      `https://api.telegram.org/file/bot123:abc/${file.file_path}`
    )
    expect(await download.text()).toBe("grammy bytes")
  })
})

describe("Telegraf", () => {
  let bot: Telegraf | undefined
  let server: EmulatorServer | undefined
  afterEach(async () => {
    bot?.stop()
    bot = undefined
    await server?.close()
    server = undefined
  })

  it("runs commands and callback queries over a real port", async () => {
    const emulator = makeTgBotEmulator()
    server = await serve(emulator)
    bot = new Telegraf("123:abc", { telegram: { apiRoot: server.url } })
    bot.start((ctx) =>
      ctx.reply("Pick a color", {
        reply_markup: { inline_keyboard: [[{ text: "Blue", callback_data: "color:blue" }]] }
      })
    )
    bot.action(/^color:(.+)$/, async (ctx) => {
      await ctx.answerCbQuery()
      await ctx.editMessageText(`You picked ${ctx.match[1]}`)
    })
    bot.on("text", (ctx) => ctx.reply(`You said: ${ctx.message.text}`))
    void bot.launch()

    emulator.sendMessage("/start")
    expect((await emulator.nextBotMessage()).text).toBe("Pick a color")

    const edited = emulator.nextEvent(isEdit)
    emulator.tapButton("color:blue")
    await edited
    expect(emulator.messages.at(-1)?.text).toBe("You picked blue")

    emulator.sendMessage("hello")
    expect((await emulator.nextBotMessage()).text).toBe("You said: hello")
  })

  it("uploads a file and gets its link", async () => {
    const emulator = makeTgBotEmulator()
    server = await serve(emulator)
    bot = new Telegraf("123:abc", { telegram: { apiRoot: server.url } })
    bot.command("doc", (ctx) =>
      ctx.replyWithDocument({ source: Buffer.from("telegraf bytes"), filename: "t.txt" })
    )
    void bot.launch()

    emulator.sendMessage("/doc")
    const message = await emulator.nextBotMessage()
    expect(message.document?.file_name).toBe("t.txt")

    const link = await bot.telegram.getFileLink(message.document?.file_id ?? "")
    expect(await (await fetch(link)).text()).toBe("telegraf bytes")
  })
})
