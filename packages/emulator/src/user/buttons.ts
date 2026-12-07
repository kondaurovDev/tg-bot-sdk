/**
 * @module user-buttons
 * Tapping an inline button: the button is looked up in the message's inline
 * keyboard or in the `buttons` blocks of its rich message, nested ones too.
 */
import type { CallbackQuery, Message, RichBlock } from "tsgram/api"

import type { TapButtonOptions } from "../emulator/types"
import { isInlineKeyboard } from "../message/outgoing"
import type { EmulatorState } from "../state/state"

// A rich message carries its buttons as `buttons` blocks, which may sit
// inside containers (quotations, details, collages, list items).
const richHasButton = (blocks: readonly RichBlock[], callback_data: string): boolean =>
  blocks.some((block) => {
    if (block.type === "buttons") {
      return block.buttons.some((button) => button.callback_data === callback_data)
    }
    if ("blocks" in block) return richHasButton(block.blocks, callback_data)
    if (block.type === "list") {
      return block.items.some((item) => richHasButton(item.blocks, callback_data))
    }
    return false
  })

const keyboardHasButton = (message: Message, callback_data: string): boolean =>
  isInlineKeyboard(message.reply_markup) &&
  message.reply_markup.inline_keyboard.some((row) =>
    row.some((button) => button.callback_data === callback_data)
  )

const hasButton = (message: Message, callback_data: string): boolean =>
  keyboardHasButton(message, callback_data) ||
  (message.rich_message !== undefined && richHasButton(message.rich_message.blocks, callback_data))

export const tapButton =
  (state: EmulatorState) =>
  (callback_data: string, options: TapButtonOptions = {}): CallbackQuery => {
    const message =
      options.message_id !== undefined
        ? state.findMessage("tap a button in", options.message_id)
        : [...state.messages].reverse().find((m) => hasButton(m, callback_data))
    if (!message || !hasButton(message, callback_data)) {
      throw new Error(`tapButton: no message has a button with callback_data "${callback_data}"`)
    }
    const callback_query: CallbackQuery = {
      id: String(state.nextCallbackId++),
      from: state.user,
      chat_instance: String(state.chat.id),
      message,
      data: callback_data
    }
    state.pushUpdate({ callback_query })
    return callback_query
  }
