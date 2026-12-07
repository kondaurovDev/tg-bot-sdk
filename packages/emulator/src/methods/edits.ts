/**
 * @module methods-edits
 * Editing the bot's messages: text (or a rich message, Bot API 10.1),
 * caption and inline keyboard. Each edit stamps `edit_date` and tells
 * listeners.
 */
import type {
  EditMessageCaptionInput,
  EditMessageReplyMarkupInput,
  EditMessageTextInput,
  Message
} from "tsgram/api"

import { captionFields } from "../message/outgoing"
import { resolveRich } from "../message/rich"
import { parseOutgoingText } from "../message/text"
import type { EmulatorState } from "../state/state"

const edited = (state: EmulatorState, message: Message): Message => {
  message.edit_date = state.nowSeconds()
  state.emit({ type: "message_edited", message })
  return message
}

/** An edit without a keyboard removes the one the message had. */
const setMarkup = (message: Message, markup: Message["reply_markup"] | undefined): void => {
  if (markup) message.reply_markup = markup
  else delete message.reply_markup
}

export const editMessageText =
  (state: EmulatorState) =>
  (input: EditMessageTextInput): Message => {
    const message = state.findMessage("edit", input.message_id)
    if (input.text !== undefined) {
      const parsed = parseOutgoingText(input.text, input.parse_mode)
      message.text = parsed.text
      if (parsed.entities) message.entities = parsed.entities
      else delete message.entities
    }
    if (input.rich_message) message.rich_message = resolveRich(input.rich_message)
    setMarkup(message, input.reply_markup)
    return edited(state, message)
  }

export const editMessageCaption =
  (state: EmulatorState) =>
  (input: EditMessageCaptionInput): Message => {
    const message = state.findMessage("edit", input.message_id)
    const fields = captionFields(input)
    if (fields.caption !== undefined) {
      message.caption = fields.caption
      if (fields.caption_entities) message.caption_entities = fields.caption_entities
      else delete message.caption_entities
    } else {
      delete message.caption
      delete message.caption_entities
    }
    return edited(state, message)
  }

export const editMessageReplyMarkup =
  (state: EmulatorState) =>
  (input: EditMessageReplyMarkupInput): Message => {
    const message = state.findMessage("edit", input.message_id)
    setMarkup(message, input.reply_markup)
    return edited(state, message)
  }

export const editMethods = (state: EmulatorState) => ({
  edit_message_text: editMessageText(state),
  edit_message_caption: editMessageCaption(state),
  edit_message_reply_markup: editMessageReplyMarkup(state)
})
