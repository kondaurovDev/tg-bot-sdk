import { makeTgBotEmulator } from "@tsgram/emulator"
import { expect, it } from "vitest"

import { bot } from "../src/bot"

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
