/**
 * @module bot-runner
 * The page's side of the bot worker. Every run starts a fresh worker (a
 * restart must cancel in-flight polling, or the Bot API answers 409) and
 * returns a new `EmulatorPort` over it: the chat sees a new chat per run.
 */
import type { ChatPortEvent, EmulatorPort } from "@tsgram/emulator-react"

import type { PlaygroundMode, WorkerCommand, WorkerEvent } from "./protocol"

export interface RunOptions {
  mode: PlaygroundMode
  code: string
  token?: string
}

export interface BotRunner {
  /** Start the bot in a fresh worker; the port talks to this run only. */
  run(options: RunOptions): EmulatorPort
  stop(): void
  /** Every worker event of every run (logs, updates, results, errors). */
  onEvent(listener: (event: WorkerEvent) => void): () => void
}

// The chat's view of a worker event, if it has one
const toPortEvent = (event: WorkerEvent): ChatPortEvent | undefined => {
  switch (event.type) {
    case "chat-event":
      return event.event
    case "handle-result":
      return { type: "bot_idle" }
    case "action-error":
      return { type: "action_error", error: event.error }
    default:
      return undefined
  }
}

const createWorker = () =>
  new Worker(new URL("./bot-worker.ts", import.meta.url), { type: "module" })

type Listeners = ReadonlySet<(event: WorkerEvent) => void>

/** A fresh worker running the code, and the chat's port to it. */
const startRun = (
  { mode, code, token }: RunOptions,
  listeners: Listeners
): { worker: Worker; port: EmulatorPort } => {
  const current = createWorker()
  const chatListeners = new Set<(event: ChatPortEvent) => void>()
  // Files the chat asked for, by request id
  const fileRequests = new Map<number, (event: Extract<WorkerEvent, { type: "file" }>) => void>()
  // Widget requests waiting for the bot's answer, by request id
  const widgetRequests = new Map<
    number,
    (event: Extract<WorkerEvent, { type: "widget-answer" }>) => void
  >()
  let nextRequestId = 1
  current.addEventListener("message", (msg: MessageEvent<WorkerEvent>) => {
    if (msg.data.type === "file") {
      fileRequests.get(msg.data.request_id)?.(msg.data)
      fileRequests.delete(msg.data.request_id)
      return
    }
    if (msg.data.type === "widget-answer") {
      widgetRequests.get(msg.data.request_id)?.(msg.data)
      widgetRequests.delete(msg.data.request_id)
      return
    }
    for (const listener of listeners) listener(msg.data)
    const portEvent = toPortEvent(msg.data)
    if (portEvent) for (const listener of chatListeners) listener(portEvent)
  })
  const send = (command: WorkerCommand) => current.postMessage(command)
  send({
    command: "run-bot",
    mode,
    code,
    logLevel: "debug",
    ...(token === undefined ? {} : { token })
  })

  const port: EmulatorPort = {
    subscribe(listener) {
      chatListeners.add(listener)
      return () => chatListeners.delete(listener)
    },
    sendMessage: (text, options = {}) => send({ command: "user-message", text, ...options }),
    sendFile: (file) => send({ command: "user-file", ...file }),
    tapButton: (data, message_id) => send({ command: "tap-button", data, message_id }),
    react: (message_id, emoji) => send({ command: "user-react", message_id, emoji }),
    deleteMessage: (message_id) => send({ command: "delete-message", message_id }),
    sendInlineQuery: (query) => send({ command: "inline-query", query }),
    chooseInlineResult: (result_id) => send({ command: "choose-inline-result", result_id }),
    getFile: (file_id) =>
      new Promise((resolve, reject) => {
        const request_id = nextRequestId++
        fileRequests.set(request_id, ({ file, error }) =>
          file ? resolve(file) : reject(new Error(error ?? "File not found"))
        )
        send({ command: "get-file", request_id, file_id })
      }),
    widgetRequest: (message_id, data) =>
      new Promise((resolve, reject) => {
        const request_id = nextRequestId++
        widgetRequests.set(request_id, ({ outcome }) =>
          outcome ? resolve(outcome) : reject(new Error("Widget request failed"))
        )
        send({ command: "widget-request", request_id, message_id, data })
      })
  }
  return { worker: current, port }
}

export const createBotRunner = (): BotRunner => {
  const listeners = new Set<(event: WorkerEvent) => void>()
  let worker: Worker | undefined

  const stop = () => {
    worker?.terminate()
    worker = undefined
  }

  return {
    run(options) {
      stop()
      const started = startRun(options, listeners)
      worker = started.worker
      return started.port
    },
    stop,
    onEvent(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    }
  }
}
