/**
 * @module api-chat
 * Chat-level methods: identity, chat actions, callback answers, reactions.
 */
import type {
  AnswerCallbackQueryInput,
  AnswerInlineQueryInput,
  BotFullInfo,
  ChatFullInfo,
  ReactionType,
  SendChatActionInput,
  SetMessageReactionInput
} from "tsgram/api"

import { EmulatorApiError } from "../state/errors"
import type { EmulatorState } from "../state/state"

const reactionEmoji = (reaction: ReactionType): string => {
  switch (reaction.type) {
    case "emoji":
      return reaction.emoji
    case "custom_emoji":
      return "🧩"
    default:
      return "⭐"
  }
}

export const chatMethods = (state: EmulatorState) => ({
  // The full info, not the `User` carried by the bot's messages: on top of it
  // come the settings, as `set_my_settings` left them
  get_me: (): BotFullInfo => ({
    id: state.bot.id,
    is_bot: true,
    first_name: state.bot.first_name,
    ...(state.bot.username !== undefined ? { username: state.bot.username } : {}),
    ...state.profile.settings
  }),

  // `get_chat` returns the full info, not the short `Chat` carried by messages:
  // the fields it requires on top get the values of a plain private chat.
  get_chat: (): ChatFullInfo => ({
    ...state.chat,
    accent_color_id: 0,
    max_reaction_count: 11,
    accepted_gift_types: {
      unlimited_gifts: false,
      limited_gifts: false,
      unique_gifts: false,
      premium_subscription: false,
      gifts_from_channels: false
    }
  }),

  send_chat_action: (input: SendChatActionInput): boolean => {
    state.emit({ type: "chat_action", action: input.action })
    return true
  },

  answer_callback_query: (input: AnswerCallbackQueryInput): boolean => {
    state.emit({
      type: "callback_answered",
      callback_query_id: input.callback_query_id,
      ...(input.text ? { text: input.text } : {}),
      ...(input.show_alert !== undefined ? { show_alert: input.show_alert } : {})
    })
    return true
  },

  answer_inline_query: (input: AnswerInlineQueryInput): boolean => {
    const asked = state.inlineAnswers.get(input.inline_query_id)
    if (!asked) {
      throw new EmulatorApiError(400, "Bad Request: query is too old or query ID is invalid")
    }
    asked.results = input.results
    state.emit({
      type: "inline_results",
      inline_query_id: input.inline_query_id,
      results: input.results
    })
    return true
  },

  set_message_reaction: (input: SetMessageReactionInput): boolean => {
    state.findMessage("react to", input.message_id)
    const emojis = (input.reaction ?? []).map(reactionEmoji)
    if (emojis.length === 0) {
      state.reactions.delete(input.message_id)
    } else {
      state.reactions.set(input.message_id, emojis)
    }
    state.emit({ type: "reactions", message_id: input.message_id, reactions: emojis })
    return true
  }
})
