/**
 * @module bars
 * The strips around the history: the header with the bot's name and
 * "typing…", and the bar over the composer naming the message replied to.
 */
import type { Message } from "tsgram/api"

import { textOf } from "../message/text"

export interface ChatHeaderProps {
  title: string
  busy: boolean
  onRestart: (() => void) | undefined
}

export const ChatHeader = ({ title, busy, onRestart }: ChatHeaderProps) => (
  <div className="tgc-header">
    <div className="tgc-avatar">{title.slice(0, 1).toUpperCase()}</div>
    <div className="tgc-header-text">
      <div className="tgc-title">{title}</div>
      <div className={`tgc-subtitle${busy ? " tgc-subtitle-busy" : ""}`}>
        {busy ? "typing…" : "bot"}
      </div>
    </div>
    {onRestart && (
      <button
        type="button"
        className="tgc-icon-button"
        data-testid="chat-restart"
        title="Restart the bot and clear the chat"
        onClick={onRestart}
      >
        ↻
      </button>
    )}
  </div>
)

export const ReplyBar = ({ replyTo, onCancel }: { replyTo: Message; onCancel(): void }) => (
  <div className="tgc-reply-bar">
    <div className="tgc-reply-bar-text">
      <div className="tgc-reply-bar-name">Reply to {replyTo.from?.is_bot ? "Bot" : "You"}</div>
      <div className="tgc-reply-bar-preview">{textOf(replyTo) ?? "…"}</div>
    </div>
    <button type="button" className="tgc-icon-button" title="Cancel reply" onClick={onCancel}>
      ×
    </button>
  </div>
)
