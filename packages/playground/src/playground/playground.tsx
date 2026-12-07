/**
 * @module playground
 * `<Playground>`: write a bot in Monaco, run it in a Web Worker against the
 * in-browser emulator (chatting with it in `<Chat>`) or against a real bot
 * token (chatting in Telegram). Edits are saved per example and restart
 * the bot once they compile.
 */
import { useEffect, useReducer, useState } from "react"

import { initialLogs, logsReducer } from "../console/logs"
import { MonacoPane } from "../editor/monaco-pane"
import type { PlaygroundMode } from "../runner/protocol"
import { onEditorReady, pickExample, resetExample, shareCode, type CodeContext } from "./code"
import { useDialogs, useToasts } from "./dialogs"
import { Header } from "./header"
import { useSession, type Session } from "./session"
import { readShareLink } from "./share"
import { Side } from "./side"
import { useSplit } from "./split"
import { storage } from "./storage"
import { useTheme } from "./theme"
import { Toolbar } from "./toolbar"

export interface PlaygroundProps {
  /** Where the header's back link goes. Default: `"/"`. */
  docsHref?: string
}

/** Another mode stops the bot; the emulator starts it again, a saved token reconnects. */
const switchMode = (
  session: Session,
  next: PlaygroundMode,
  setLogsOpen: (open: boolean) => void
) => {
  if (next === session.mode) return
  session.setMode(next)
  session.latest.current.mode = next
  storage.setMode(next)
  setLogsOpen(next === "real")
  session.stop(false)
  if (next === "virtual") void session.run()
  else {
    const token = storage.token()
    if (token && !session.real) void session.connect(token)
  }
}

const forgetToken = (session: Session) => {
  storage.setToken(null)
  if (session.real) session.stop(true)
  session.forget()
}

export const Playground = ({ docsHref = "/" }: PlaygroundProps) => {
  // A link may name the example (?example=) and carry code (#code=)
  const [link] = useState(() => readShareLink(new URL(window.location.href)))
  const [theme, setTheme] = useTheme()
  const [errorCount, setErrorCount] = useState(0)
  const [modified, setModified] = useState(false)
  const [logs, dispatchLogs] = useReducer(logsReducer, initialLogs)
  const [logsOpen, setLogsOpen] = useState(() => storage.mode() === "real")
  const toasts = useToasts()
  const dialogs = useDialogs()
  const showToast = toasts.show
  const { confirm } = dialogs
  const session = useSession({ link, showToast, confirm, dispatchLogs, setLogsOpen })
  const split = useSplit()
  const ctx: CodeContext = {
    session,
    link,
    theme,
    showToast,
    confirm,
    dispatchLogs,
    setModified,
    setErrorCount
  }

  // Monaco has its own themes; the editor may come after the first render
  useEffect(() => session.editor.current?.setTheme(theme), [theme])

  const connectBot = async () => {
    const token = await dialogs.promptToken(storage.token() ?? "")
    if (token) await session.connect(token)
  }

  return (
    <div className="pg-root" data-theme={theme}>
      <Header
        docsHref={docsHref}
        mode={session.mode}
        onMode={(next) => switchMode(session, next, setLogsOpen)}
        onRun={() => void session.run()}
        onStop={() => session.stop(true)}
        theme={theme}
        onTheme={setTheme}
        status={session.status}
        real={session.real}
        onConnect={() => void connectBot()}
        onForget={() => forgetToken(session)}
      />
      <main ref={split.main} className={`pg-main${split.dragging ? " pg-dragging" : ""}`}>
        <section className="pg-editor-pane">
          <Toolbar
            example={session.example}
            onPick={(file) => pickExample(ctx, file)}
            modified={modified}
            onReset={() => void resetExample(ctx)}
            onShare={() => void shareCode(ctx)}
            build={session.build}
            errorCount={errorCount}
            onErrors={() => session.editor.current?.revealFirstError()}
            onFailed={() => setLogsOpen(true)}
          />
          <MonacoPane onReady={(ready) => void onEditorReady(ctx, ready)} />
        </section>
        <div
          className={`pg-divider${split.dragging ? " pg-dragging" : ""}`}
          onPointerDown={split.startDrag}
        />
        <Side
          session={session}
          theme={theme}
          showToast={showToast}
          onConnect={() => void connectBot()}
          logs={logs}
          logsOpen={logsOpen}
          onToggleLogs={() => setLogsOpen(!logsOpen)}
          onClearLogs={() => dispatchLogs({ type: "clear" })}
        />
      </main>
      {toasts.element}
      {dialogs.element}
    </div>
  )
}
