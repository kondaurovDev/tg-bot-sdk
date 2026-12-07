import { Readable } from "node:stream"

import { createBot } from "tsgram"
import { makeTgBotClient } from "tsgram/client"
import { afterEach, describe, expect, it } from "vitest"

import { makeTgBotEmulator } from "~/emulator/emulator"
import { serve, type EmulatorServer } from "~/http/node"

const API = "https://api.telegram.org/bot123:abc"

const call = async (
  emulator: ReturnType<typeof makeTgBotEmulator>,
  method: string,
  init?: RequestInit
): Promise<{ status: number; body: Record<string, unknown> }> => {
  const response = await emulator.fetch(`${API}/${method}`, init)
  return { status: response.status, body: await response.json() }
}

const postJson = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body)
})

describe("emulator.fetch", () => {
  it("answers a JSON call like the Bot API, under any method spelling", async () => {
    const emulator = makeTgBotEmulator()

    for (const method of ["sendMessage", "send_message", "SENDMESSAGE"]) {
      const { status, body } = await call(emulator, method, postJson({ chat_id: 1, text: method }))
      expect(status).toBe(200)
      expect(body).toMatchObject({ ok: true, result: { text: method, chat: { id: 1 } } })
    }
    expect(emulator.messages.map((m) => m.text)).toEqual([
      "sendMessage",
      "send_message",
      "SENDMESSAGE"
    ])
  })

  it("accepts the test environment path and a GET with a query string", async () => {
    const emulator = makeTgBotEmulator()

    const me = await emulator.fetch(`${API}/test/getMe`)
    expect(await me.json()).toMatchObject({
      ok: true,
      result: { is_bot: true, username: "emulator_bot" }
    })

    const sent = await emulator.fetch(`${API}/sendMessage?chat_id=1&text=123`)
    // `text` stays a string though it looks like a number
    expect(await sent.json()).toMatchObject({ ok: true, result: { text: "123" } })
  })

  it("reads urlencoded parameters back into numbers, booleans and objects", async () => {
    const emulator = makeTgBotEmulator()
    const markup = { inline_keyboard: [[{ text: "Go", callback_data: "go" }]] }

    const { body } = await call(emulator, "sendMessage", {
      method: "POST",
      body: new URLSearchParams({
        chat_id: "1",
        text: "true",
        disable_notification: "true",
        reply_markup: JSON.stringify(markup)
      })
    })

    expect(body).toMatchObject({ ok: true, result: { text: "true", reply_markup: markup } })
  })

  it("takes files from multipart, also through attach://", async () => {
    const emulator = makeTgBotEmulator()

    const form = new FormData()
    form.set("chat_id", "1")
    form.set("caption", "a doc")
    form.set("document", new File(["hello"], "hello.txt"))
    const doc = await call(emulator, "sendDocument", { method: "POST", body: form })
    expect(doc.body).toMatchObject({
      ok: true,
      result: { caption: "a doc", document: { file_name: "hello.txt", file_size: 5 } }
    })

    const attached = new FormData()
    attached.set("chat_id", "1")
    attached.set("photo", "attach://pic")
    attached.set("pic", new File(["pixels"], "pic.jpg"))
    const photo = await call(emulator, "sendPhoto", { method: "POST", body: attached })
    expect(photo.body).toMatchObject({ ok: true, result: { photo: [{ file_size: 6 }] } })
  })

  it("takes a multipart body sent as a stream, as grammY does", async () => {
    const emulator = makeTgBotEmulator()
    const form = new FormData()
    form.set("chat_id", "1")
    form.set("document", new File(["streamed"], "stream.txt"))
    const encoded = new Request("http://x", { method: "POST", body: form })

    const { body } = await call(emulator, "sendDocument", {
      method: "POST",
      headers: { "content-type": encoded.headers.get("content-type") ?? "" },
      body: encoded.body
    })

    expect(body).toMatchObject({
      ok: true,
      result: { document: { file_name: "stream.txt", file_size: 8 } }
    })

    // grammY in Node: a Node `Readable` (an async iterable), not a web stream
    const again = new Request("http://x", { method: "POST", body: form })
    const chunks = async function* () {
      for await (const chunk of again.body ?? []) yield chunk
    }
    const fromNode = await call(emulator, "sendDocument", {
      method: "POST",
      headers: { "content-type": again.headers.get("content-type") ?? "" },
      // What Node's fetch accepts as a body, though `BodyInit` does not list it
      body: Readable.from(chunks()) as unknown as BodyInit
    })
    expect(fromNode.body).toMatchObject({
      ok: true,
      result: { document: { file_name: "stream.txt" } }
    })
  })

  it("serves the bytes behind get_file", async () => {
    const emulator = makeTgBotEmulator()
    const form = new FormData()
    form.set("chat_id", "1")
    form.set("document", new File(["file body"], "notes.txt"))
    const { body } = await call(emulator, "sendDocument", { method: "POST", body: form })
    const file_id = (body.result as { document: { file_id: string } }).document.file_id

    const file = await call(emulator, "getFile", postJson({ file_id }))
    const file_path = (file.body.result as { file_path: string }).file_path
    expect(file_path).toBe(`${file_id}/notes.txt`)

    const download = await emulator.fetch(`https://api.telegram.org/file/bot123:abc/${file_path}`)
    expect(await download.text()).toBe("file body")
  })

  it("answers errors with the code as the status", async () => {
    const emulator = makeTgBotEmulator()

    const unknown = await call(emulator, "sendTelepathy", postJson({}))
    expect(unknown).toEqual({
      status: 404,
      body: { ok: false, error_code: 404, description: "Not Found: method not found" }
    })

    const missing = await call(emulator, "getFile", postJson({ file_id: "nope" }))
    expect(missing.status).toBe(400)
    expect(missing.body).toMatchObject({ ok: false, error_code: 400 })

    const broken = await call(emulator, "sendMessage", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{"
    })
    expect(broken.status).toBe(400)
  })

  it("delete_webhook drops pending updates when asked, as polling libraries do on start", async () => {
    const emulator = makeTgBotEmulator()
    emulator.sendMessage("old")

    const info = await call(emulator, "getWebhookInfo")
    expect(info.body).toMatchObject({ ok: true, result: { url: "", pending_update_count: 1 } })

    await call(emulator, "deleteWebhook", postJson({ drop_pending_updates: true }))
    const updates = await call(emulator, "getUpdates", postJson({}))
    expect(updates.body).toEqual({ ok: true, result: [] })
  })
})

describe("serve", () => {
  let server: EmulatorServer | undefined
  afterEach(async () => {
    await server?.close()
    server = undefined
  })

  it("runs a bot built on the plain HTTP client against the emulator over a real port", async () => {
    const emulator = makeTgBotEmulator()
    server = await serve(emulator)
    expect(server.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/)

    const bot = await createBot()
      .onMessage(({ command, text }) => [
        command("/start", ({ ctx }) => ctx.reply("Welcome!")),
        text(({ payload, ctx }) => ctx.reply(`You said: ${payload.text}`))
      ])
      .run({
        client: makeTgBotClient({ bot_token: "123:abc", base_url: server.url }),
        poll: { poll_timeout: 1 }
      })

    try {
      emulator.sendMessage("/start")
      expect((await emulator.nextBotMessage()).text).toBe("Welcome!")
      emulator.sendMessage("hi")
      expect((await emulator.nextBotMessage()).text).toBe("You said: hi")
    } finally {
      bot.stop()
    }
  })

  it("round-trips a file through the client's getFile over HTTP", async () => {
    const emulator = makeTgBotEmulator()
    server = await serve(emulator.fetch)
    const client = makeTgBotClient({ bot_token: "123:abc", base_url: server.url })

    const message = await client.execute("send_document", {
      chat_id: 1,
      document: { file_content: new TextEncoder().encode("over the wire"), file_name: "wire.txt" }
    })
    const file_id = message.document?.file_id ?? ""
    const file = await client.getFile({ fileId: file_id })

    expect(new TextDecoder().decode(file.content)).toBe("over the wire")
  })
})
