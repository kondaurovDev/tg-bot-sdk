/**
 * @module methods-messages
 * Sending, deleting, forwarding and copying messages.
 */
import type {
  CopyMessageInput,
  DeleteMessageInput,
  DeleteMessagesInput,
  ForwardMessageInput,
  Message,
  SendMessageInput
} from "tsgram/api"

import { isInlineKeyboard, outgoingBase } from "../message/outgoing"
import { parseOutgoingText } from "../message/text"
import { EmulatorApiError } from "../state/errors"
import type { EmulatorState } from "../state/state"

export const sendMessage =
  (state: EmulatorState) =>
  (input: SendMessageInput): Message => {
    state.clearDraft()
    const parsed = parseOutgoingText(input.text, input.parse_mode)
    return state.storeMessage({
      ...outgoingBase(state, input),
      text: parsed.text,
      ...(parsed.entities ? { entities: parsed.entities } : {})
    })
  }

const removeMessage = (state: EmulatorState, message_id: number): void => {
  state.messages = state.messages.filter((m) => m.message_id !== message_id)
  state.emit({ type: "message_deleted", message_id })
}

export const deleteMessage =
  (state: EmulatorState) =>
  (input: DeleteMessageInput): boolean => {
    state.findMessage("delete", input.message_id)
    removeMessage(state, input.message_id)
    return true
  }

export const deleteMessages =
  (state: EmulatorState) =>
  (input: DeleteMessagesInput): boolean => {
    for (const message_id of input.message_ids) removeMessage(state, message_id)
    return true
  }

export const forwardMessage =
  (state: EmulatorState) =>
  (input: ForwardMessageInput): Message => {
    const original = state.findMessage("forward", input.message_id)
    if (original.has_protected_content) {
      throw new EmulatorApiError(400, "Bad Request: message can't be forwarded")
    }
    return state.storeMessage({
      ...original,
      message_id: state.nextMessageId++,
      date: state.nowSeconds(),
      from: state.bot,
      forward_origin: { type: "user", date: original.date, sender_user: original.from ?? state.bot }
    })
  }

export const copyMessage =
  (state: EmulatorState) =>
  (input: CopyMessageInput): { message_id: number } => {
    // A copy, unlike a forward, has no link back to the original
    const { forward_origin: _origin, ...original } = state.findMessage("copy", input.message_id)
    // Widget messages can't be copied (Bot API 10.4)
    if (original.widget) throw new EmulatorApiError(400, "Bad Request: message can't be copied")
    const copy = state.storeMessage({
      ...original,
      message_id: state.nextMessageId++,
      date: state.nowSeconds(),
      from: state.bot,
      ...(isInlineKeyboard(input.reply_markup) ? { reply_markup: input.reply_markup } : {})
    })
    return { message_id: copy.message_id }
  }

export const messageMethods = (state: EmulatorState) => ({
  send_message: sendMessage(state),
  delete_message: deleteMessage(state),
  delete_messages: deleteMessages(state),
  forward_message: forwardMessage(state),
  copy_message: copyMessage(state)
})
