import { createBot } from "tsgram"

/** What the bot does: one place, shared by the entry point and the tests. */
export const bot = createBot().onMessage(({ command, text }) => [
  command("/start", ({ ctx }) => ctx.reply("Hi! Send me anything and I will echo it back.")),
  text(({ payload, ctx }) => ctx.reply(`You said: ${payload.text}`))
])
