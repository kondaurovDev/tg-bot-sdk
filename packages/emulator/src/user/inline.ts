/**
 * @module user-inline
 * Inline mode from the user's side: typing `@bot query`, then picking one of
 * the results the bot answered with.
 */
import type { ChosenInlineResult, InlineQuery, InlineQueryResult } from "tsgram/api"

import { isInlineKeyboard } from "../message/outgoing"
import { parseOutgoingText } from "../message/text"
import type { EmulatorState } from "../state/state"
import { deliver, userMessage } from "./messages"

export const sendInlineQuery =
  (state: EmulatorState) =>
  (query: string): InlineQuery => {
    const inline_query: InlineQuery = {
      id: String(state.nextInlineQueryId++),
      from: state.user,
      query,
      offset: "",
      chat_type: "private"
    }
    state.inlineAnswers.set(inline_query.id, { query, results: [] })
    state.lastInlineQueryId = inline_query.id
    state.pushUpdate({ inline_query })
    return inline_query
  }

/**
 * Sent by the user, made by the bot: its parse mode (or entities) applies,
 * the message says "via @bot", and the result's keyboard comes along.
 */
const postResult = (state: EmulatorState, result: InlineQueryResult): void => {
  const content = "input_message_content" in result ? result.input_message_content : undefined
  if (!content || !("message_text" in content)) return
  const parsed = content.entities
    ? { text: content.message_text, entities: content.entities }
    : parseOutgoingText(content.message_text, content.parse_mode)
  const markup = "reply_markup" in result ? result.reply_markup : undefined
  deliver(state, {
    ...userMessage(state),
    text: parsed.text,
    ...(parsed.entities ? { entities: parsed.entities } : {}),
    via_bot: state.bot,
    ...(isInlineKeyboard(markup) ? { reply_markup: markup } : {})
  })
}

export const chooseInlineResult =
  (state: EmulatorState) =>
  (result_id: string): ChosenInlineResult => {
    for (const [, answer] of [...state.inlineAnswers].reverse()) {
      const result = answer.results.find((r) => "id" in r && r.id === result_id)
      if (!result) continue
      const chosen: ChosenInlineResult = { result_id, from: state.user, query: answer.query }
      state.pushUpdate({ chosen_inline_result: chosen })
      postResult(state, result)
      return chosen
    }
    throw new Error(`chooseInlineResult: no answered result with id "${result_id}"`)
  }
