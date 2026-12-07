/**
 * @module user-messages
 * What the user writes: text, media, edits of their own messages, deletions
 * and reactions. Each action changes the chat and delivers the update
 * Telegram would.
 */
import type { Message, ReactionType } from "tsgram/api"
import type { FileContent } from "tsgram/client"

import type { UserMediaOptions, UserSendOptions } from "../emulator/types"
import type { EmulatorState } from "../state/state"
import { commandEntities } from "../message/text"

/** The fields every message from the user starts with. */
export const userMessage = (state: EmulatorState): Message => ({
  message_id: state.nextMessageId++,
  date: state.nowSeconds(),
  chat: state.chat,
  from: state.user
})

/** Puts the user's message in the chat and hands the bot its update. */
export const deliver = (state: EmulatorState, message: Message): Message => {
  state.storeMessage(message)
  state.pushUpdate({ message })
  return message
}

export const sendMessage =
  (state: EmulatorState) =>
  (text: string, options: UserSendOptions = {}): Message => {
    const entities = commandEntities(text)
    const replyTo =
      options.reply_to !== undefined
        ? state.messages.find((m) => m.message_id === options.reply_to)
        : undefined
    return deliver(state, {
      ...userMessage(state),
      text,
      ...(entities ? { entities } : {}),
      ...(replyTo ? { reply_to_message: replyTo } : {})
    })
  }

export const deleteMessage =
  (state: EmulatorState) =>
  (message_id: number): void => {
    const exists = state.messages.some((m) => m.message_id === message_id)
    if (!exists) throw new Error(`deleteMessage: message ${message_id} not found`)
    state.messages = state.messages.filter((m) => m.message_id !== message_id)
    state.reactions.delete(message_id)
    state.emit({ type: "message_deleted", message_id })
  }

const sendUserMedia = (
  state: EmulatorState,
  file: FileContent,
  options: UserMediaOptions,
  fields: (file_id: string) => Partial<Message>
): Message => {
  const file_id = state.registerUpload({ content: file.file_content, file_name: file.file_name })
  return deliver(state, {
    ...userMessage(state),
    ...fields(file_id),
    ...(options.caption ? { caption: options.caption } : {})
  })
}

export const sendPhoto =
  (state: EmulatorState) =>
  (file: FileContent, options: UserMediaOptions = {}): Message =>
    sendUserMedia(state, file, options, (file_id) => ({
      photo: [
        {
          file_id,
          file_unique_id: `${file_id}-u`,
          width: 800,
          height: 600,
          file_size: file.file_content.byteLength
        }
      ]
    }))

export const sendDocument =
  (state: EmulatorState) =>
  (file: FileContent, options: UserMediaOptions = {}): Message =>
    sendUserMedia(state, file, options, (file_id) => ({
      document: {
        file_id,
        file_unique_id: `${file_id}-u`,
        file_name: file.file_name,
        file_size: file.file_content.byteLength
      }
    }))

export const editMessage =
  (state: EmulatorState) =>
  (message_id: number, text: string): Message => {
    const message = state.messages.find((m) => m.message_id === message_id)
    if (!message) throw new Error(`editMessage: message ${message_id} not found`)
    if (message.from?.id !== state.user.id) {
      throw new Error("editMessage: only the user's own messages can be edited")
    }
    message.text = text
    const entities = commandEntities(text)
    if (entities) message.entities = entities
    else delete message.entities
    message.edit_date = state.nowSeconds()
    state.emit({ type: "message_edited", message })
    state.pushUpdate({ edited_message: message })
    return message
  }

// The spec narrows `emoji` to the reactions Telegram offers. The user side
// takes any string and stays lenient, so this is a deliberate assertion.
const toReactionTypes = (emojis: readonly string[]): ReactionType[] =>
  // oxlint-disable-next-line typescript/consistent-type-assertions
  emojis.map((emoji) => ({ type: "emoji", emoji }) as ReactionType)

export const react =
  (state: EmulatorState) =>
  (message_id: number, emoji: string | null): void => {
    state.findMessage("react to", message_id)
    const old = state.reactions.get(message_id) ?? []
    const next = emoji ? [emoji] : []
    if (next.length === 0) state.reactions.delete(message_id)
    else state.reactions.set(message_id, next)
    state.emit({ type: "reactions", message_id, reactions: next })
    state.pushUpdate({
      message_reaction: {
        chat: state.chat,
        message_id,
        date: state.nowSeconds(),
        user: state.user,
        old_reaction: toReactionTypes(old),
        new_reaction: toReactionTypes(next)
      }
    })
  }
