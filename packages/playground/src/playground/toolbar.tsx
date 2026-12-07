/**
 * @module toolbar
 * Over the editor: the example picker, Reset, the build line and Share.
 */
import { ExamplePicker } from "../examples/picker"
import type { Build } from "./session"

const clock = (at: number) =>
  new Date(at).toLocaleTimeString("en-GB", { hour12: false, hour: "2-digit", minute: "2-digit" })

interface BuildStatusProps {
  build: Build
  errorCount: number
  onErrors(): void
  onFailed(): void
}

const ErrorsButton = ({ label, onClick }: { label: string; onClick(): void }) => (
  <button
    type="button"
    className="pg-build-errors"
    data-testid="errors-button"
    title="Go to the first error"
    onClick={onClick}
  >
    {label}
  </button>
)

/** The line for a build that is not held back by errors. */
const statusOf = (build: Build, onFailed: () => void) => {
  switch (build.kind) {
    case "editing":
      return <span className="pg-build-muted">Editing…</span>
    case "compiling":
      return <span className="pg-build-muted">Compiling…</span>
    case "running":
      return (
        <span className="pg-build-ok">
          {build.restarted ? "Bot restarted" : "Bot started"} {clock(build.at)}
        </span>
      )
    case "failed":
      return (
        <button type="button" className="pg-build-errors" onClick={onFailed}>
          Bot failed to start · console
        </button>
      )
    default:
      return null
  }
}

/** "Compiling…", "Bot restarted 18:42", or the errors that kept it from restarting. */
const BuildStatus = ({ build, errorCount, onErrors, onFailed }: BuildStatusProps) => {
  const errors = `${errorCount} error${errorCount === 1 ? "" : "s"}`
  if (build.kind === "errors") {
    return (
      <span className="pg-build" data-testid="build-status" data-state="errors">
        <ErrorsButton label={`${errors} · bot not restarted`} onClick={onErrors} />
      </span>
    )
  }
  return (
    <span className="pg-build" data-testid="build-status" data-state={build.kind}>
      {statusOf(build, onFailed)}
      {errorCount > 0 && <ErrorsButton label={errors} onClick={onErrors} />}
    </span>
  )
}

export interface ToolbarProps extends BuildStatusProps {
  example: string
  onPick(file: string): void
  /** The code differs from the example's: Reset shows. */
  modified: boolean
  onReset(): void
  onShare(): void
}

export const Toolbar = ({
  example,
  onPick,
  modified,
  onReset,
  onShare,
  ...build
}: ToolbarProps) => (
  <div className="pg-toolbar">
    <span className="pg-toolbar-label">Example</span>
    <ExamplePicker active={example} onPick={onPick} />
    {modified && (
      <button
        type="button"
        className="pg-reset"
        data-testid="example-reset"
        title="Discard your edits and restore the example's original code"
        onClick={onReset}
      >
        Reset
      </button>
    )}
    <div className="pg-toolbar-end">
      <BuildStatus {...build} />
      <button
        type="button"
        className="pg-share"
        data-testid="share"
        title="Copy a link to this example, with your code if you changed it"
        onClick={onShare}
      >
        Share
      </button>
    </div>
  </div>
)
