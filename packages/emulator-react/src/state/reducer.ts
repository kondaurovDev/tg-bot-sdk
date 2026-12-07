/**
 * @module reducer
 * The chat's state, folded from port events: the history, the streamed
 * draft, reactions, and whether the bot is busy.
 */
import type { BotCommand, InlineQueryResult, Message, ReplyKeyboardMarkup } from "tsgram/api"
import type { EmulatorDraft } from "@tsgram/emulator"

import type { ChatPortEvent } from "./port"

export interface ChatState {
  messages: readonly Message[]
  draft: EmulatorDraft | null
  /** Reactions by message id. */
  reactions: Readonly<Record<number, readonly string[]>>
  /** The user did something and the bot has not answered yet. */
  waiting: boolean
  /** The bot sent a chat action a moment ago. */
  typing: boolean
  /** What the Menu button lists (`set_my_commands`). */
  commands: readonly BotCommand[]
  /** The reply keyboard the bot set last, until it removes it. */
  replyKeyboard: ReplyKeyboardMarkup | null
  /** The bot's answer to the latest inline query. */
  inlineResults: readonly InlineQueryResult[]
}

export const initialChatState: ChatState = {
  messages: [],
  draft: null,
  reactions: {},
  waiting: false,
  typing: false,
  commands: [],
  replyKeyboard: null,
  inlineResults: []
}

export type ChatAction =
  | ChatPortEvent
  | { type: "user_acted" }
  | { type: "typing_over" }
  /** The user left inline mode: the results go away. */
  | { type: "inline_closed" }
  | { type: "reset" }

const withoutKey = <V>(record: Readonly<Record<number, V>>, key: number): Record<number, V> =>
  Object.fromEntries(Object.entries(record).filter(([k]) => Number(k) !== key))

type MessageAction = Extract<
  ChatAction,
  { type: "message" | "message_edited" | "message_deleted" | "widget_data_changed" }
>

/** The history changed: a message came, was edited, deleted, or its widget's state moved. */
const reduceMessages = (state: ChatState, action: MessageAction): ChatState => {
  switch (action.type) {
    case "message": {
      // A message from the bot ends the wait and its "typing…", as in Telegram
      const fromBot = action.message.from?.is_bot === true
      return {
        ...state,
        messages: [...state.messages, action.message],
        waiting: fromBot ? false : state.waiting,
        typing: fromBot ? false : state.typing
      }
    }
    case "message_edited":
      return {
        ...state,
        messages: state.messages.map((m) =>
          m.message_id === action.message.message_id ? action.message : m
        )
      }
    case "message_deleted":
      return {
        ...state,
        messages: state.messages.filter((m) => m.message_id !== action.message_id),
        reactions: withoutKey(state.reactions, action.message_id)
      }
    case "widget_data_changed":
      return {
        ...state,
        messages: state.messages.map((m) =>
          m.message_id === action.message_id ? { ...m, widget: action.widget } : m
        )
      }
  }
}

const isMessageAction = (action: ChatAction): action is MessageAction =>
  action.type === "message" ||
  action.type === "message_edited" ||
  action.type === "message_deleted" ||
  action.type === "widget_data_changed"

export const chatReducer = (state: ChatState, action: ChatAction): ChatState => {
  if (isMessageAction(action)) return reduceMessages(state, action)
  switch (action.type) {
    case "reset":
      return initialChatState
    case "user_acted":
      return { ...state, waiting: true }
    case "typing_over":
      return { ...state, typing: false }
    case "bot_idle":
    case "action_error":
      return { ...state, waiting: false }
    case "draft":
      return { ...state, draft: action.draft, waiting: false }
    case "draft_cleared":
      return { ...state, draft: null }
    case "chat_action":
      return { ...state, typing: true }
    case "commands_changed":
      return { ...state, commands: action.commands }
    case "reply_keyboard":
      return { ...state, replyKeyboard: action.keyboard }
    case "inline_results":
      return { ...state, inlineResults: action.results }
    case "inline_closed":
      return { ...state, inlineResults: [] }
    case "reactions":
      return {
        ...state,
        reactions:
          action.reactions.length === 0
            ? withoutKey(state.reactions, action.message_id)
            : { ...state.reactions, [action.message_id]: action.reactions }
      }
    default:
      return state
  }
}
