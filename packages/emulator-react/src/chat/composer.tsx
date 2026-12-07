/**
 * @module composer
 * The input row: the commands menu, attach, the text field, the reply
 * keyboard's toggle and send.
 */
import type { BotCommand } from "tsgram/api"
import { useRef } from "react"

import type { UserFile } from "../state/port"
import { CommandsMenu } from "./keyboards"

/** A picked file as the port sends it; typed text becomes its caption. */
export const userFileOf = async (file: File, caption: string): Promise<UserFile> => ({
  bytes: new Uint8Array(await file.arrayBuffer()),
  file_name: file.name,
  kind: file.type.startsWith("image/") ? "photo" : "document",
  ...(caption ? { caption } : {})
})

const AttachButton = ({ onFile }: { onFile(file: File): void }) => {
  const fileInput = useRef<HTMLInputElement>(null)
  return (
    <>
      <input
        ref={fileInput}
        type="file"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ""
          if (file) onFile(file)
        }}
      />
      <button
        type="button"
        className="tgc-icon-button tgc-attach"
        data-testid="chat-attach"
        title="Attach a file (typed text becomes the caption)"
        onClick={() => fileInput.current?.click()}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        >
          <path d="M21 12.5 12.6 20.9a5.5 5.5 0 0 1-7.8-7.8l8.5-8.5a3.7 3.7 0 0 1 5.2 5.2l-8.5 8.5a1.8 1.8 0 0 1-2.6-2.6l7.8-7.8" />
        </svg>
      </button>
    </>
  )
}

const KeyboardToggle = ({ folded, onToggle }: { folded: boolean; onToggle(): void }) => (
  <button
    type="button"
    className={`tgc-icon-button tgc-keyboard-toggle${folded ? "" : " tgc-open"}`}
    data-testid="keyboard-toggle"
    title={folded ? "Show the bot's keyboard" : "Hide the bot's keyboard"}
    onClick={onToggle}
  >
    ⌨
  </button>
)

export interface ComposerProps {
  input: string
  onInput(text: string): void
  placeholder: string
  onSend(): void
  onFile(file: File): void
  /** What the Menu button lists: the commands the bot set. */
  commands: readonly BotCommand[]
  onCommand(command: string): void
  /** Whether the bot's reply keyboard is folded; `undefined` when there is none. */
  keyboardFolded: boolean | undefined
  onToggleKeyboard(): void
}

export const Composer = (props: ComposerProps) => (
  <div className="tgc-composer">
    {props.commands.length > 0 && (
      <CommandsMenu commands={props.commands} onPick={props.onCommand} />
    )}
    <AttachButton onFile={props.onFile} />
    <input
      type="text"
      className="tgc-input"
      data-testid="chat-input"
      placeholder={props.placeholder}
      autoComplete="off"
      spellCheck={false}
      value={props.input}
      onChange={(event) => props.onInput(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === "Enter") props.onSend()
      }}
    />
    {props.keyboardFolded !== undefined && (
      <KeyboardToggle folded={props.keyboardFolded} onToggle={props.onToggleKeyboard} />
    )}
    <button
      type="button"
      className="tgc-send"
      data-testid="chat-send"
      title="Send"
      onClick={props.onSend}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
        <path d="M2.4 21.6 22.8 12 2.4 2.4l.01 7.2 14.4 2.4-14.4 2.4z" />
      </svg>
    </button>
  </div>
)
