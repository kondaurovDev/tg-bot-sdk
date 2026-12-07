/**
 * @module header
 * The playground's header: back to the docs, the mode switch, Run / Stop
 * for a real bot, the theme toggle, and the real bot's connection.
 */
import type { PlaygroundMode } from "../runner/protocol"
import type { BotStatus, RealBot } from "./session"
import { storage } from "./storage"
import type { Theme } from "./theme"

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.userAgent)

const PhoneIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <rect x="6" y="2" width="12" height="20" rx="3" />
    <path d="M11 18h2" strokeLinecap="round" />
  </svg>
)

const PlaneIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
    <path d="M2.4 21.6 22.8 12 2.4 2.4l.01 7.2 14.4 2.4-14.4 2.4z" />
  </svg>
)

const ModeSwitch = ({
  mode,
  onMode
}: {
  mode: PlaygroundMode
  onMode(mode: PlaygroundMode): void
}) => (
  <div className="pg-modes">
    <button
      type="button"
      className={`pg-mode${mode === "virtual" ? " pg-active" : ""}`}
      data-testid="mode-virtual"
      title="Run the bot in an in-browser emulator — no token needed"
      onClick={() => onMode("virtual")}
    >
      <PhoneIcon />
      Emulator
    </button>
    <button
      type="button"
      className={`pg-mode${mode === "real" ? " pg-active" : ""}`}
      data-testid="mode-real"
      title="Run against your real Telegram bot via its token"
      onClick={() => onMode("real")}
    >
      <PlaneIcon />
      Real bot
    </button>
  </div>
)

const RunButton = ({
  running,
  onRun,
  onStop
}: {
  running: boolean
  onRun(): void
  onStop(): void
}) => (
  <button
    type="button"
    className={running ? "pg-run pg-run-stop" : "pg-run"}
    data-testid="run"
    onClick={running ? onStop : onRun}
  >
    {running ? "■ Stop" : "▶ Run"}
    {!running && <span className="pg-run-hint">{isMac ? "⌘⏎" : "Ctrl+⏎"}</span>}
  </button>
)

interface ConnectionProps {
  status: BotStatus
  real: RealBot | null
  onConnect(): void
  onForget(): void
}

const RealConnection = ({ status, real, onConnect, onForget }: ConnectionProps) => (
  <>
    <span className="pg-status pg-wide-only">
      <span className={`pg-dot pg-dot-${status}`} />
      {real ? <span className="pg-bot-name">@{real.name}</span> : "Not connected"}
    </span>
    <button
      type="button"
      className={real ? "pg-button-quiet" : "pg-button-primary"}
      data-testid="connect"
      onClick={onConnect}
    >
      {real ? "Reconnect" : "Connect bot"}
    </button>
    {real && storage.token() && (
      <button type="button" className="pg-forget" title="Remove saved token" onClick={onForget}>
        Forget
      </button>
    )}
  </>
)

export interface HeaderProps extends ConnectionProps {
  docsHref: string
  mode: PlaygroundMode
  onMode(mode: PlaygroundMode): void
  onRun(): void
  onStop(): void
  theme: Theme
  onTheme(theme: Theme): void
}

export const Header = ({
  docsHref,
  mode,
  onMode,
  onRun,
  onStop,
  theme,
  onTheme,
  ...connection
}: HeaderProps) => (
  <header className="pg-header">
    <a href={docsHref} className="pg-back" title="Docs">
      ←<span className="pg-wide-only"> Docs</span>
    </a>
    <span className="pg-brand">Playground</span>
    <ModeSwitch mode={mode} onMode={onMode} />
    {mode === "real" && connection.real !== null && (
      <RunButton running={connection.status === "running"} onRun={onRun} onStop={onStop} />
    )}
    <div className="pg-header-end">
      <button
        type="button"
        className="pg-theme-toggle"
        data-testid="theme-toggle"
        title={theme === "dark" ? "Switch to the light theme" : "Switch to the dark theme"}
        onClick={() => onTheme(theme === "dark" ? "light" : "dark")}
      >
        {theme === "dark" ? "☀" : "☾"}
      </button>
      {mode === "real" ? (
        <RealConnection {...connection} />
      ) : (
        <span className="pg-status pg-desktop-only">
          <span className={`pg-dot pg-dot-${connection.status}`} />
          in-browser emulator
        </span>
      )}
    </div>
  </header>
)
