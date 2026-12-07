import { makeTgBotEmulator } from "@tsgram/emulator"
import { SECRET_TOKEN_HEADER } from "tsgram"
import { expect, it } from "vitest"

import { bot } from "../src/bot"
import worker from "../src/worker"

// The emulator is an in-memory Bot API: the bot runs unchanged, no token, no network
it("greets on /start and echoes text", async () => {
  const emulator = makeTgBotEmulator()
  const instance = await bot.run({ client: emulator.client })

  try {
    emulator.sendMessage("/start")
    expect((await emulator.nextBotMessage()).text).toBe(
      "Hi! Send me anything and I will echo it back."
    )

    emulator.sendMessage("hello")
    expect((await emulator.nextBotMessage()).text).toBe("You said: hello")
  } finally {
    instance.stop()
  }
})

it("answers a webhook delivery that carries the secret", async () => {
  const emulator = makeTgBotEmulator()
  const webhook = bot.webhook({ client: emulator.client, secret_token: "test-secret" })

  // The update Telegram would deliver for this message
  emulator.sendMessage("ping")
  const [update] = await emulator.client.execute("get_updates", {})

  const response = await webhook(
    new Request("https://bot.example/webhook", {
      method: "POST",
      headers: { "content-type": "application/json", [SECRET_TOKEN_HEADER]: "test-secret" },
      body: JSON.stringify(update)
    })
  )

  expect(response.status).toBe(200)
  expect(emulator.messages.at(-1)?.text).toBe("You said: ping")
})

it("refuses a webhook call without the secret", async () => {
  const env = { BOT_TOKEN: "123:abc", WEBHOOK_SECRET: "test-secret" }
  const request = new Request("https://bot.example/webhook", { method: "POST", body: "{}" })

  const response = await worker.fetch(request, env)

  expect(response.status).toBe(403)
})
