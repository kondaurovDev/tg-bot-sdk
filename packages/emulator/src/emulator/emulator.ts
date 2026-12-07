/**
 * @module emulator
 * Assembles one emulator instance: identities, state, the Bot API
 * method table, the `TgBotClient` facade, and the user-side controls.
 */
import type { Chat, Update, User } from "tsgram/api"

import { makeHttpHandler } from "../http/handler"
import { makeEmulatorClient } from "../methods/client"
import { makeMethodTable } from "../methods/table"
import { EmulatorState } from "../state/state"
import { userActions } from "../user/actions"
import type { EmulatorOptions, TgBotEmulator } from "./types"
import { nextBotMessage, nextEvent } from "./wait"

/** The user, the bot and their private chat, with the options applied. */
const makeParticipants = (options: EmulatorOptions): { user: User; bot: User; chat: Chat } => {
  const user: User = { id: 1, is_bot: false, first_name: "You", ...options.user }
  const bot: User = {
    id: 10_000,
    is_bot: true,
    first_name: "Bot",
    username: "emulator_bot",
    ...options.bot
  }
  const chat: Chat = {
    id: options.chat_id ?? 1,
    type: "private",
    ...(user.first_name ? { first_name: user.first_name } : {})
  }
  return { user, bot, chat }
}

export const makeTgBotEmulator = (options: EmulatorOptions = {}): TgBotEmulator => {
  const { user, bot, chat } = makeParticipants(options)
  const state = new EmulatorState(user, bot, chat)
  const methods = makeMethodTable(state)
  const client = makeEmulatorClient(state, methods)

  return {
    client,
    fetch: makeHttpHandler(state, client, Object.keys(methods)),
    user,
    bot,
    chat,
    get messages() {
      return [...state.messages]
    },
    get draft() {
      return state.activeDraft
    },
    get replyKeyboard() {
      return state.replyKeyboard
    },
    get reactions() {
      return Object.fromEntries(state.reactions)
    },
    get inlineResults() {
      const id = state.lastInlineQueryId
      return id ? [...(state.inlineAnswers.get(id)?.results ?? [])] : []
    },
    ...userActions(state),
    pushUpdate: (update: Omit<Update, "update_id">) => state.pushUpdate(update),
    subscribe: (listener) => state.subscribe(listener),
    nextEvent: nextEvent(state),
    nextBotMessage: nextBotMessage(state),
    reset: () => state.reset()
  }
}
