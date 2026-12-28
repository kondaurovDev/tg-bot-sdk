export const loadConfig = () => {
  try {
    process.loadEnvFile()
  } catch {
    // No .env file: the variables come from the shell
  }

  const token = process.env.TOKEN
  const chatId = process.env.CHAT_ID

  if (!token || token.trim() === "") {
    throw new Error("TOKEN environment variable is required and must be non-empty")
  }

  if (!chatId || chatId.trim() === "") {
    throw new Error("CHAT_ID environment variable is required and must be non-empty")
  }

  return {
    token,
    chatId
  }
}
