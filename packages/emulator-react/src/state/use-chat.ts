/**
 * @module use-chat
 * `useChat` follows a port's chat through `chatReducer` and gives the user's
 * actions; it is what `<Chat>` renders from, and a custom UI can use it alone.
 */
import { useEffect, useMemo, useReducer, useRef } from "react"

import type { ChatPortEvent, EmulatorPort, UserFile } from "./port"
import { chatReducer, initialChatState, type ChatState } from "./reducer"

/** How long a `send_chat_action` keeps "typing…" on (Telegram: about 5 s). */
export const CHAT_ACTION_MS = 5000

export interface ChatActions {
  inlineQuery(query: string): void
  chooseInlineResult(result_id: string): void
  closeInline(): void
  send(text: string, options?: { reply_to?: number }): void
  sendFile(file: UserFile): void
  tapButton(callback_data: string, message_id: number): void
  react(message_id: number, emoji: string | null): void
  deleteMessage(message_id: number): void
}

/**
 * Follow a port's chat. A new port starts a new chat: the state resets.
 * `onEvent` sees every port event (for toasts, logs) after it is applied.
 */
export const useChat = (
  port: EmulatorPort,
  onEvent?: (event: ChatPortEvent) => void
): { state: ChatState; actions: ChatActions } => {
  const [state, dispatch] = useReducer(chatReducer, initialChatState)
  const onEventRef = useRef(onEvent)
  onEventRef.current = onEvent

  useEffect(() => {
    dispatch({ type: "reset" })
    let typingTimer: ReturnType<typeof setTimeout> | undefined
    const unsubscribe = port.subscribe((event) => {
      dispatch(event)
      if (event.type === "chat_action") {
        clearTimeout(typingTimer)
        typingTimer = setTimeout(() => dispatch({ type: "typing_over" }), CHAT_ACTION_MS)
      }
      onEventRef.current?.(event)
    })
    return () => {
      clearTimeout(typingTimer)
      unsubscribe()
    }
  }, [port])

  const actions = useMemo<ChatActions>(() => {
    // A message, a file or a tap waits for the bot; a reaction or a delete does not
    const acted = () => dispatch({ type: "user_acted" })
    return {
      send: (text, options = {}) => {
        acted()
        port.sendMessage(text, options)
      },
      sendFile: (file) => {
        acted()
        port.sendFile(file)
      },
      tapButton: (callback_data, message_id) => {
        acted()
        port.tapButton(callback_data, message_id)
      },
      react: (message_id, emoji) => port.react(message_id, emoji),
      inlineQuery: (query) => port.sendInlineQuery(query),
      chooseInlineResult: (result_id) => {
        dispatch({ type: "inline_closed" })
        acted()
        port.chooseInlineResult(result_id)
      },
      closeInline: () => dispatch({ type: "inline_closed" }),
      deleteMessage: (message_id) => port.deleteMessage(message_id)
    }
  }, [port])

  return { state, actions }
}
