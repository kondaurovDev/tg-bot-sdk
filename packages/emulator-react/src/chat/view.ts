/**
 * @module view
 * The chat's own state beside the bot's: what is typed, the message
 * replied to, the open menu, the folded keyboard; and what taps inside
 * messages do.
 */
import type { InlineKeyboardButton, Message } from "tsgram/api"
import { useCallback, useEffect, useMemo, useState } from "react"

import type { RenderHandlers } from "../message/text"
import type { EmulatorPort } from "../state/port"
import type { ChatState } from "../state/reducer"
import type { ChatServices, ChatTheme } from "../state/services"
import type { ChatActions } from "../state/use-chat"

export interface MenuState {
  message: Message
  x: number
  y: number
}

/** What is typed, the message replied to, the open menu, the folded keyboard. */
export const useChatView = (port: EmulatorPort, state: ChatState) => {
  const [input, setInput] = useState("")
  const [replyTo, setReplyTo] = useState<Message | null>(null)
  const [menu, setMenu] = useState<MenuState | null>(null)
  // The user can fold the reply keyboard away; a new one shows again
  const [keyboardFolded, setKeyboardFolded] = useState(false)

  // A new chat (a new port) starts without a reply or a menu
  useEffect(() => {
    setReplyTo(null)
    setMenu(null)
  }, [port])

  // The reply target or the menu's message may be deleted under them
  useEffect(() => {
    const ids = new Set(state.messages.map((m) => m.message_id))
    if (replyTo && !ids.has(replyTo.message_id)) setReplyTo(null)
    if (menu && !ids.has(menu.message.message_id)) setMenu(null)
  }, [state.messages, replyTo, menu])

  useEffect(() => setKeyboardFolded(false), [state.replyKeyboard])

  return { input, setInput, replyTo, setReplyTo, menu, setMenu, keyboardFolded, setKeyboardFolded }
}

export type ChatView = ReturnType<typeof useChatView>

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

/** The query in "@<username> query", or `null` when the composer is not in inline mode. */
export const inlineQueryOf = (input: string, botUsername: string | undefined): string | null => {
  if (!botUsername) return null
  const match = new RegExp(`^@${escapeRegExp(botUsername)}(?:\\s+([\\s\\S]*))?$`, "i").exec(input)
  return match ? (match[1] ?? "") : null
}

/** Inline mode: "@<botUsername> query" in the composer asks the bot once the user pauses. */
export const useInlineQuery = (
  input: string,
  botUsername: string | undefined,
  actions: ChatActions
): string | null => {
  const inlineQuery = inlineQueryOf(input, botUsername)
  const { inlineQuery: askInline, closeInline } = actions
  useEffect(() => {
    if (inlineQuery === null) {
      closeInline()
      return
    }
    // As in Telegram, the query goes out once the user pauses typing
    const timer = setTimeout(() => askInline(inlineQuery), 300)
    return () => clearTimeout(timer)
  }, [inlineQuery, askInline, closeInline])
  return inlineQuery
}

/** What message content gets from the chat: files, widget requests, the clipboard, the theme. */
export const useServices = (
  port: EmulatorPort,
  copy: (text: string) => void,
  theme: ChatTheme
): ChatServices =>
  useMemo(
    () => ({
      getFile: (file_id) => port.getFile(file_id),
      widgetRequest: (message_id, data) => port.widgetRequest(message_id, data),
      copy,
      theme
    }),
    [port, copy, theme]
  )

export interface TapsInput {
  state: ChatState
  actions: ChatActions
  copy(text: string): void
  quickReactions: readonly string[]
}

/** What taps inside messages do: commands, buttons, reactions. */
export const useTaps = ({ state, actions, copy, quickReactions }: TapsInput) => {
  const handlersFor = useCallback(
    (message_id: number): RenderHandlers => ({
      command: (text) => actions.send(text),
      callback: (data) => actions.tapButton(data, message_id),
      copy
    }),
    [actions, copy]
  )
  const draftHandlers = useMemo(() => handlersFor(0), [handlersFor])

  const toggleReaction = (message: Message, emoji: string) => {
    const current = state.reactions[message.message_id] ?? []
    actions.react(message.message_id, current.includes(emoji) ? null : emoji)
  }

  return {
    handlersFor,
    draftHandlers,
    toggleReaction,
    quickReact: (message: Message) => {
      const quick = quickReactions[0]
      if (quick) toggleReaction(message, quick)
    },
    keyboardButton: (button: InlineKeyboardButton, message: Message) => {
      if (button.url) window.open(button.url, "_blank", "noopener")
      else if (button.copy_text) copy(button.copy_text.text)
      else if (button.callback_data) actions.tapButton(button.callback_data, message.message_id)
    }
  }
}
