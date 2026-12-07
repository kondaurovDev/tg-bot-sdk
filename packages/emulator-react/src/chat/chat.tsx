/**
 * @module chat
 * `<Chat>`: a Telegram-like chat with the bot behind a port — header,
 * history, streamed draft, typing indicator, the message menu, and the
 * composer with replies and attachments.
 */
import type { Message } from "tsgram/api"
import { useCallback, type ReactNode } from "react"

import { textOf } from "../message/text"
import type { ChatPortEvent, EmulatorPort } from "../state/port"
import { ChatServicesContext, type ChatTheme } from "../state/services"
import { useChat } from "../state/use-chat"
import { ChatHeader, ReplyBar } from "./bars"
import { Composer, userFileOf } from "./composer"
import { History } from "./history"
import { InlineResults, ReplyKeyboard } from "./keyboards"
import { MessageMenu } from "./menu"
import type { ChatState } from "../state/reducer"
import type { ChatActions } from "../state/use-chat"
import {
  useChatView,
  useInlineQuery,
  useServices,
  useTaps,
  type ChatView,
  type MenuState
} from "./view"

export const QUICK_REACTIONS = ["👍", "🔥", "❤️", "😁", "🤣", "💩"]

export type NoticeKind = "success" | "error"

export interface ChatProps {
  port: EmulatorPort
  /** The bot's name in the header. Default: `"Bot"`. */
  title?: string
  /** Shown as `data-bot` on the root, for tests and styling. */
  status?: "idle" | "running" | "error"
  /** Shows a restart button in the header. */
  onRestart?: () => void
  /** Short messages for a toast: "Copied", a callback query's answer text. */
  onNotice?: (text: string, kind: NoticeKind) => void
  /** Every port event, after the chat has applied it. */
  onEvent?: (event: ChatPortEvent) => void
  /** The text over the empty chat. */
  emptyHint?: ReactNode
  /** The command the empty chat offers to send; `null` offers none. Default: `"/start"`. */
  startCommand?: string | null
  /**
   * The bot's username, without "@". Typing `@<username> query` in the
   * composer then asks the bot inline, as in Telegram.
   */
  botUsername?: string
  /** Light or dark, as Telegram's day and night themes. Default: `"light"`. */
  theme?: ChatTheme
  /** The reactions in the message menu; the first is the double-tap one. */
  quickReactions?: readonly string[]
  className?: string
}

interface MenuForProps {
  menu: MenuState
  quickReactions: readonly string[]
  chosen: readonly string[]
  onReact(message: Message, emoji: string): void
  onReply(message: Message): void
  onCopy(text: string): void
  onDelete(message: Message): void
  onClose(): void
}

/** The message menu over `menu.message`; every choice closes it. */
const MenuFor = ({ menu, onClose, ...props }: MenuForProps) => {
  const text = textOf(menu.message)
  const thenClose = (run: () => void) => () => {
    run()
    onClose()
  }
  return (
    <MessageMenu
      x={menu.x}
      y={menu.y}
      quickReactions={props.quickReactions}
      chosen={props.chosen}
      onReact={(emoji) => thenClose(() => props.onReact(menu.message, emoji))()}
      onReply={thenClose(() => props.onReply(menu.message))}
      onCopy={text === undefined ? undefined : thenClose(() => props.onCopy(text))}
      onDelete={thenClose(() => props.onDelete(menu.message))}
      onClose={onClose}
    />
  )
}

interface ChatInputProps {
  state: ChatState
  actions: ChatActions
  view: ChatView
  /** The composer is in inline mode: its results show. */
  inlineOpen: boolean
  send(text: string): void
}

/** Under the history: inline results, the reply bar, the composer, the reply keyboard. */
const ChatInput = ({ state, actions, view, inlineOpen, send }: ChatInputProps) => {
  const { input, setInput, replyTo, keyboardFolded, setKeyboardFolded } = view
  const keyboard = state.replyKeyboard
  return (
    <>
      {inlineOpen && state.inlineResults.length > 0 && (
        <InlineResults
          results={state.inlineResults}
          onPick={(result_id) => {
            actions.chooseInlineResult(result_id)
            setInput("")
          }}
        />
      )}
      {replyTo && <ReplyBar replyTo={replyTo} onCancel={() => view.setReplyTo(null)} />}
      <Composer
        input={input}
        onInput={setInput}
        placeholder={keyboard?.input_field_placeholder ?? "Message"}
        onSend={() => send(input)}
        onFile={(file) =>
          void userFileOf(file, input.trim()).then((userFile) => {
            actions.sendFile(userFile)
            setInput("")
          })
        }
        commands={state.commands}
        onCommand={(command) => actions.send(command)}
        keyboardFolded={keyboard ? keyboardFolded : undefined}
        onToggleKeyboard={() => setKeyboardFolded(!keyboardFolded)}
      />
      {keyboard && !keyboardFolded && (
        <ReplyKeyboard
          keyboard={keyboard}
          onPress={(text) => {
            send(text)
            if (keyboard.one_time_keyboard) setKeyboardFolded(true)
          }}
        />
      )}
    </>
  )
}

/** Port events, with a callback query's answer text also shown as a notice. */
const useEvents = (onNotice: ChatProps["onNotice"], onEvent: ChatProps["onEvent"]) =>
  useCallback(
    (event: ChatPortEvent) => {
      if (event.type === "callback_answered" && event.text) onNotice?.(event.text, "success")
      onEvent?.(event)
    },
    [onNotice, onEvent]
  )

const useCopy = (onNotice: ChatProps["onNotice"]) =>
  useCallback(
    (text: string) => {
      void navigator.clipboard?.writeText(text)
      onNotice?.("Copied to clipboard", "success")
    },
    [onNotice]
  )

export const Chat = (props: ChatProps) => {
  const { port, theme = "light", quickReactions = QUICK_REACTIONS } = props
  const { state, actions } = useChat(port, useEvents(props.onNotice, props.onEvent))
  const view = useChatView(port, state)
  const inlineQuery = useInlineQuery(view.input, props.botUsername, actions)
  const copy = useCopy(props.onNotice)
  const services = useServices(port, copy, theme)
  const taps = useTaps({ state, actions, copy, quickReactions })
  const busy = state.waiting || state.typing
  const { menu, setMenu, setInput, setReplyTo, replyTo } = view
  // Stable: the menu listens for outside clicks and Escape with it
  const closeMenu = useCallback(() => setMenu(null), [setMenu])

  const send = (text: string) => {
    const trimmed = text.trim()
    if (!trimmed) return
    actions.send(trimmed, replyTo ? { reply_to: replyTo.message_id } : {})
    setInput("")
    setReplyTo(null)
  }

  return (
    <ChatServicesContext.Provider value={services}>
      <div
        className={`tgc-chat${props.className ? ` ${props.className}` : ""}`}
        data-testid="chat"
        data-theme={theme}
        data-bot={props.status}
        data-busy={String(busy)}
      >
        <ChatHeader title={props.title ?? "Bot"} busy={busy} onRestart={props.onRestart} />
        <History
          state={state}
          busy={busy}
          handlersFor={taps.handlersFor}
          draftHandlers={taps.draftHandlers}
          emptyHint={props.emptyHint ?? "Your bot runs right here in the browser."}
          startCommand={props.startCommand === undefined ? "/start" : props.startCommand}
          onSend={actions.send}
          onMenu={(message, x, y) => setMenu({ message, x, y })}
          onQuickReact={taps.quickReact}
          onKeyboardButton={taps.keyboardButton}
        />
        <ChatInput
          state={state}
          actions={actions}
          view={view}
          inlineOpen={inlineQuery !== null}
          send={send}
        />
        {menu && (
          <MenuFor
            menu={menu}
            quickReactions={quickReactions}
            chosen={state.reactions[menu.message.message_id] ?? []}
            onReact={taps.toggleReaction}
            onReply={setReplyTo}
            onCopy={copy}
            onDelete={(message) => actions.deleteMessage(message.message_id)}
            onClose={closeMenu}
          />
        )}
      </div>
    </ChatServicesContext.Provider>
  )
}
