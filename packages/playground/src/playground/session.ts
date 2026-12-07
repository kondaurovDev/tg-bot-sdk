/**
 * @module session
 * The bot the playground runs: the mode, the example, the worker and the
 * port the chat talks to, the status and the build line, the connected
 * real bot. Callbacks registered once (the editor's, the worker's) read the
 * current values through `latest`.
 */
import type { ChatPortEvent, EmulatorPort } from "@tsgram/emulator-react"
import { useCallback, useEffect, useRef, useState, type RefObject } from "react"

import type { LogsAction } from "../console/logs"
import type { CodeEditor } from "../editor/monaco"
import { findExample, DEFAULT_EXAMPLE } from "../examples/examples"
import { checkToken } from "../real/connect"
import { createBotRunner, type BotRunner } from "../runner/bot-runner"
import type { PlaygroundMode, WorkerEvent } from "../runner/protocol"
import type { ConfirmOptions, ToastKind } from "./dialogs"
import type { ShareLink } from "./share"
import { storage } from "./storage"

export type BotStatus = "idle" | "running" | "error"

/** What the toolbar says about the code and the bot it became. */
export type Build =
  | { kind: "idle" }
  | { kind: "editing" }
  | { kind: "compiling" }
  | { kind: "running"; at: number; restarted: boolean }
  | { kind: "errors" }
  | { kind: "failed" }

export interface RealBot {
  token: string
  name: string
}

interface Latest {
  mode: PlaygroundMode
  example: string
  status: BotStatus
  real: RealBot | null
}

// The chat before the first run: it has nothing to talk to
export const idlePort = (): EmulatorPort => {
  const listeners = new Set<(event: ChatPortEvent) => void>()
  const refuse = () => {
    for (const listener of listeners) {
      listener({ type: "action_error", error: "Bot is not running — press Run" })
    }
  }
  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    sendMessage: refuse,
    sendFile: refuse,
    tapButton: refuse,
    react: refuse,
    deleteMessage: refuse,
    getFile: () => Promise.reject(new Error("Bot is not running")),
    widgetRequest: () => Promise.resolve({ ok: false, code: "NOT_ALLOWED" }),
    sendInlineQuery: refuse,
    chooseInlineResult: refuse
  }
}

/** The example a link names, else the last one opened, else the default. */
const initialExample = (link: ShareLink) => {
  const wanted = link.example ?? storage.example()
  return wanted && findExample(wanted) ? wanted : DEFAULT_EXAMPLE
}

export interface SessionInput {
  link: ShareLink
  showToast(text: string, kind: ToastKind): void
  confirm(options: ConfirmOptions): Promise<boolean>
  dispatchLogs(action: LogsAction): void
  setLogsOpen(open: boolean): void
}

interface WorkerEventDeps extends Pick<SessionInput, "showToast" | "dispatchLogs" | "setLogsOpen"> {
  latest: RefObject<Latest>
  quietStart: RefObject<boolean>
  setStatus(status: BotStatus): void
  setBuild(build: Build): void
}

/** The worker's events: the console, the bot's status, the toasts. */
const onWorkerEvent = (deps: WorkerEventDeps) => (event: WorkerEvent) => {
  deps.dispatchLogs({ type: "event", event })
  if (event.type === "bot-state") {
    deps.setStatus(event.state === "active" ? "running" : "idle")
    // The emulator starts the bot by itself; only a real bot's start is news
    if (event.notice && !deps.quietStart.current && deps.latest.current.mode === "real") {
      deps.showToast(event.notice, "success")
    }
    deps.quietStart.current = false
  } else if (event.type === "error") {
    deps.quietStart.current = false
    deps.setStatus("error")
    deps.latest.current.status = "error"
    deps.setBuild({ kind: "failed" })
    deps.setLogsOpen(true)
    deps.showToast(event.error, "error")
  }
}

/** ⌘⏎ / Ctrl+⏎ runs the bot. */
const useRunShortcut = (run: () => Promise<void>, latest: RefObject<Latest>) =>
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey)) return
      event.preventDefault()
      const { mode, real } = latest.current
      if (mode === "virtual" || real) void run()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [run, latest])

/** Compile the editor's code and start it in a fresh worker. */
const startRun = async (s: {
  runner: BotRunner
  editor: RefObject<CodeEditor | null>
  latest: RefObject<Latest>
  quietStart: RefObject<boolean>
  setPort(port: EmulatorPort): void
  setStatus(status: BotStatus): void
  setBuild(build: Build): void
  showToast: SessionInput["showToast"]
  dispatchLogs: SessionInput["dispatchLogs"]
}) => {
  s.setBuild({ kind: "compiling" })
  const code = await s.editor.current?.compile()
  const { mode, real, status } = s.latest.current
  if (!code || (mode === "real" && !real)) {
    s.setBuild({ kind: "idle" })
    return
  }
  const restarting = status === "running"
  // Restarts happen on every edit in the emulator: no toast for them
  s.quietStart.current = restarting
  s.dispatchLogs({ type: "new-run" })
  s.setPort(s.runner.run({ mode, code, ...(mode === "real" && real ? { token: real.token } : {}) }))
  s.setStatus("running")
  s.latest.current.status = "running"
  s.setBuild({ kind: "running", at: Date.now(), restarted: restarting })
  if (restarting && mode === "real") s.showToast("Bot restarted", "success")
}

export const useSession = ({
  link,
  showToast,
  confirm,
  dispatchLogs,
  setLogsOpen
}: SessionInput) => {
  const [runner] = useState(createBotRunner)
  const [mode, setMode] = useState<PlaygroundMode>(storage.mode)
  const [example, setExample] = useState(() => initialExample(link))
  const [build, setBuild] = useState<Build>({ kind: "idle" })
  const [status, setStatus] = useState<BotStatus>("idle")
  const [port, setPort] = useState<EmulatorPort>(idlePort)
  const [real, setReal] = useState<RealBot | null>(null)
  const editor = useRef<CodeEditor | null>(null)
  const latest = useRef<Latest>({ mode, example, status, real })
  latest.current = { ...latest.current, mode, status, real }
  const restartTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const quietStart = useRef(false)

  const run = useCallback(async () => {
    clearTimeout(restartTimer.current)
    const refs = { runner, editor, latest, quietStart }
    await startRun({ ...refs, setPort, setStatus, setBuild, showToast, dispatchLogs })
  }, [runner, showToast, dispatchLogs])

  const stop = useCallback(
    (notice: boolean) => {
      runner.stop()
      setPort(idlePort())
      setStatus("idle")
      latest.current.status = "idle"
      setBuild({ kind: "idle" })
      if (notice) showToast("Bot stopped", "success")
    },
    [runner, showToast]
  )

  const deps = { latest, quietStart, setStatus, setBuild, showToast, dispatchLogs, setLogsOpen }
  useEffect(() => runner.onEvent(onWorkerEvent(deps)), [runner, showToast])
  useEffect(() => () => runner.stop(), [runner])
  useRunShortcut(run, latest)

  const connect = useCallback(
    async (token: string) => {
      const name = await checkToken(token, { showToast, confirm, dispatchLogs })
      const bot = name === null ? null : { token, name }
      setReal(bot)
      latest.current.real = bot
      if (bot === null) {
        setStatus("idle")
        return
      }
      storage.setToken(token)
      void run()
    },
    [confirm, run, showToast, dispatchLogs]
  )

  const forget = () => {
    setReal(null)
    latest.current.real = null
  }

  const state = { mode, setMode, example, setExample, build, setBuild, status, port, real }
  return { ...state, editor, latest, restartTimer, run, stop, connect, forget }
}

export type Session = ReturnType<typeof useSession>
