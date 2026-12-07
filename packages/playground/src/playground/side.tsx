/**
 * @module side
 * The right of the playground: the emulator's chat in a phone, or the
 * real bot's card; the console below either.
 */
import { Chat, PhoneFrame, type ChatPortEvent } from "@tsgram/emulator-react"
import { useCallback } from "react"

import type { LogsState } from "../console/logs"
import { ConsolePanel } from "../console/panel"
import { RealBotCard } from "../real/card"
import type { ToastKind } from "./dialogs"
import type { Session } from "./session"
import type { Theme } from "./theme"

export interface SideProps {
  session: Session
  theme: Theme
  showToast(text: string, kind: ToastKind): void
  onConnect(): void
  logs: LogsState
  logsOpen: boolean
  onToggleLogs(): void
  onClearLogs(): void
}

export const Side = ({ session, theme, showToast, onConnect, ...panel }: SideProps) => {
  const onChatEvent = useCallback(
    (event: ChatPortEvent) => {
      if (event.type === "action_error") showToast(event.error, "error")
    },
    [showToast]
  )
  return (
    <section className="pg-side">
      <div className="pg-stage">
        {session.mode === "virtual" ? (
          <PhoneFrame theme={theme}>
            <Chat
              port={session.port}
              title="Playground Bot"
              botUsername="emulator_bot"
              theme={theme}
              status={session.status}
              onRestart={() => void session.run()}
              onNotice={showToast}
              onEvent={onChatEvent}
            />
          </PhoneFrame>
        ) : (
          <RealBotCard name={session.real?.name} onConnect={onConnect} />
        )}
      </div>
      <ConsolePanel
        logs={panel.logs}
        open={panel.logsOpen}
        onToggle={panel.onToggleLogs}
        onClear={panel.onClearLogs}
      />
    </section>
  )
}
