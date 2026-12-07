/**
 * @module history
 * The scrolling history: the messages, then the streamed draft or the
 * typing dots, or the empty chat with its start command.
 */
import type { EmulatorDraft } from "@tsgram/emulator"
import type { InlineKeyboardButton, Message } from "tsgram/api"
import { useEffect, useRef, type ReactNode } from "react"

import { RichMessageView } from "../message/rich-blocks"
import { MessageRow } from "../message/row"
import { renderEntities, type RenderHandlers } from "../message/text"
import type { ChatState } from "../state/reducer"

const DraftBubble = ({ draft, h }: { draft: EmulatorDraft; h: RenderHandlers }) => {
  let body: ReactNode
  if (draft.thinking) body = <span className="tgc-thinking">Thinking…</span>
  else if (draft.rich_message) body = <RichMessageView rich={draft.rich_message} h={h} />
  else body = renderEntities(draft.text ?? "", draft.entities ?? [], h)
  return (
    <div className="tgc-row tgc-row-in" data-testid="chat-draft">
      <div className="tgc-bubble tgc-bubble-in">
        {body}
        <span className="tgc-draft-cursor" />
      </div>
    </div>
  )
}

const TypingBubble = () => (
  <div className="tgc-row tgc-row-in" data-testid="chat-typing">
    <div className="tgc-bubble tgc-bubble-in tgc-typing">
      <span className="tgc-typing-dot" />
      <span className="tgc-typing-dot" />
      <span className="tgc-typing-dot" />
    </div>
  </div>
)

const EmptyChat = ({
  hint,
  startCommand,
  onSend
}: {
  hint: ReactNode
  startCommand: string | null
  onSend(text: string): void
}) => (
  <div className="tgc-empty">
    <p>{hint}</p>
    {startCommand && (
      <p>
        Try{" "}
        <button
          type="button"
          className="tgc-command"
          data-testid="chat-start"
          onClick={() => onSend(startCommand)}
        >
          {startCommand}
        </button>
      </p>
    )}
  </div>
)

export interface HistoryProps {
  state: ChatState
  busy: boolean
  handlersFor(message_id: number): RenderHandlers
  draftHandlers: RenderHandlers
  emptyHint: ReactNode
  startCommand: string | null
  onSend(text: string): void
  onMenu(message: Message, x: number, y: number): void
  onQuickReact(message: Message): void
  onKeyboardButton(button: InlineKeyboardButton, message: Message): void
}

export const History = ({ state, busy, handlersFor, draftHandlers, ...props }: HistoryProps) => {
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = scroller.current
    if (el) el.scrollTop = el.scrollHeight
  }, [state.messages.length, state.draft])

  return (
    <div ref={scroller} className="tgc-messages" data-testid="chat-messages">
      {state.messages.map((message) => (
        <MessageRow
          key={message.message_id}
          message={message}
          reactions={state.reactions[message.message_id]}
          handlers={handlersFor(message.message_id)}
          onMenu={props.onMenu}
          onQuickReact={props.onQuickReact}
          onKeyboardButton={props.onKeyboardButton}
        />
      ))}
      {state.draft && <DraftBubble draft={state.draft} h={draftHandlers} />}
      {busy && !state.draft && <TypingBubble />}
      {state.messages.length === 0 && !busy && (
        <EmptyChat hint={props.emptyHint} startCommand={props.startCommand} onSend={props.onSend} />
      )}
    </div>
  )
}
