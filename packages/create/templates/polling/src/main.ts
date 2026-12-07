import { bot } from "./bot"

const token = process.env.BOT_TOKEN
if (!token || token === "PASTE_YOUR_TOKEN_FROM_BOTFATHER") {
  console.error("BOT_TOKEN is not set: put the token from @BotFather in .env")
  process.exit(1)
}

// Long polling: the bot asks Telegram for updates, so it runs anywhere,
// your laptop included — no public URL, no SSL
await bot.run({ bot_token: token })
console.log("The bot is running. Open it in Telegram and send /start. Ctrl+C stops it.")
