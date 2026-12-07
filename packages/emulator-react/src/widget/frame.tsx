/**
 * @module frame
 * HTML widgets (Bot API 10.4) in a sandboxed iframe with its own opaque
 * origin. The document and its shim are `document`; this is the chat's side:
 * the iframe, its height, and the answers to what the shim posts.
 */
import type { Widget } from "tsgram/api"
import {
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DependencyList,
  type RefObject
} from "react"

import { ChatServicesContext, type ChatServices } from "../state/services"
import { readFrameMessage, WIDGET_THEMES, widgetDocument, type FrameMessage } from "./document"

const MIN_HEIGHT = 50
const MAX_HEIGHT = 600
const clampHeight = (height: number) => Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, height))

type FrameRef = RefObject<HTMLIFrameElement | null>

const postToFrame = (frame: FrameRef, message: Record<string, unknown>) =>
  frame.current?.contentWindow?.postMessage({ __tgWidgetHost: true, ...message }, "*")

/** What answering a frame's message needs. */
interface FrameHost {
  frame: FrameRef
  services: ChatServices | null
  message_id: number
  /** The height sendWidget fixed, which wins over the content's. */
  fixedHeight: number | undefined
  setHeight(height: number): void
  setReady(): void
}

/** `request()` in the widget: the bot answers through the port. */
const answerRequest = (host: FrameHost, id: number, data: string) => {
  const answer = (outcome: Record<string, unknown>) =>
    postToFrame(host.frame, { type: "answer", id, ...outcome })
  if (!host.services) {
    answer({ ok: false, code: "NOT_ALLOWED" })
    return
  }
  host.services.widgetRequest(host.message_id, data).then(
    (outcome) =>
      answer(outcome.ok ? { ok: true, result: outcome.result } : { ok: false, code: outcome.code }),
    () => answer({ ok: false, code: "FAILED" })
  )
}

const onFrameMessage = (host: FrameHost) => (message: FrameMessage) => {
  switch (message.type) {
    case "size":
      if (!host.fixedHeight) host.setHeight(clampHeight(message.height))
      host.setReady()
      break
    case "ready":
      host.setReady()
      break
    case "request":
      answerRequest(host, message.id, message.data)
      break
    case "copy":
      host.services?.copy(message.text)
      break
    case "open":
      if (message.url.startsWith("https://")) window.open(message.url, "_blank", "noopener")
      break
  }
}

/** An effect that skips the first render: for changes after the document was built. */
const useOnChange = (effect: () => void, deps: DependencyList) => {
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    effect()
    // The caller names the deps
  }, deps)
}

export interface WidgetFrameProps {
  message_id: number
  widget: Widget
  viewer?: { id: number; first_name: string }
}

export const WidgetFrame = ({
  message_id,
  widget,
  viewer = { id: 1, first_name: "You" }
}: WidgetFrameProps) => {
  const services = useContext(ChatServicesContext)
  const frame = useRef<HTMLIFrameElement>(null)
  const [height, setHeight] = useState(() => clampHeight(widget.height || 120))
  const [ready, setReady] = useState(false)

  // The document is built once per code: state changes go in by message
  const initial = useRef(widget)
  const theme = services?.theme ?? "light"
  const initialTheme = useRef(theme)
  const srcDoc = useMemo(
    () =>
      widgetDocument(widget.html, {
        colorScheme: initialTheme.current,
        chatData: initial.current.chat_data ?? null,
        publicData: initial.current.public_data ?? null,
        viewer
      }),
    // Only the code: the viewer and the first state are read once
    [widget.html]
  )

  useEffect(() => {
    const handle = onFrameMessage({
      frame,
      services,
      message_id,
      fixedHeight: widget.height,
      setHeight,
      setReady: () => setReady(true)
    })
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow) return
      const message = readFrameMessage(event.data)
      if (message) handle(message)
    }
    window.addEventListener("message", onMessage)
    return () => window.removeEventListener("message", onMessage)
  }, [services, message_id, widget.height])

  // The chat's theme changed: the widget redraws with the new palette
  useOnChange(
    () => postToFrame(frame, { type: "theme", colorScheme: theme, theme: WIDGET_THEMES[theme] }),
    [theme]
  )

  // The bot changed the state: tell the running widget
  useOnChange(
    () =>
      postToFrame(frame, {
        type: "data",
        chatData: widget.chat_data ?? null,
        publicData: widget.public_data ?? null
      }),
    [widget.chat_data, widget.public_data]
  )

  return (
    <div
      className="tgc-widget"
      data-testid="widget"
      data-ready={String(ready)}
      data-chat-data={widget.chat_data ?? ""}
      style={widget.width ? { width: Math.max(200, widget.width) } : undefined}
    >
      <iframe
        ref={frame}
        className="tgc-widget-frame"
        title="Widget"
        sandbox="allow-scripts"
        srcDoc={srcDoc}
        style={{ height }}
      />
    </div>
  )
}
