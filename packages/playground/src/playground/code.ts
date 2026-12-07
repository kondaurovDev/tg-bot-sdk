/**
 * @module code
 * What happens to the code: loaded into the editor (the visitor's edits,
 * or a link's), saved per example, restarted after edits once it
 * compiles, switched, reset and shared.
 */
import type { LogsAction } from "../console/logs"
import type { CodeEditor } from "../editor/monaco"
import { findExample } from "../examples/examples"
import type { ConfirmOptions, ToastKind } from "./dialogs"
import type { Session } from "./session"
import { decodeCode, encodeCode, shareLink, type ShareLink } from "./share"
import { storage } from "./storage"
import type { Theme } from "./theme"

// Edits restart the bot this long after the last keystroke, once they compile
const RESTART_DELAY_MS = 1500

export interface CodeContext {
  session: Session
  link: ShareLink
  theme: Theme
  showToast(text: string, kind: ToastKind): void
  confirm(options: ConfirmOptions): Promise<boolean>
  dispatchLogs(action: LogsAction): void
  setModified(modified: boolean): void
  setErrorCount(count: number): void
}

const here = () => new URL(window.location.href)

export const saveCode = (session: Session) => {
  const shipped = findExample(session.latest.current.example)
  const code = session.editor.current?.model.getValue()
  if (shipped && code !== undefined) storage.saveCode(shipped.file, code, shipped.code)
}

/** Run the edited code, if this mode runs on edits; or say what keeps it from running. */
const restartAfterEdit = async (session: Session, ready: CodeEditor) => {
  saveCode(session)
  const { mode, real, status } = session.latest.current
  const restart = mode === "virtual" || (real !== null && status === "running")
  if (!restart) session.setBuild({ kind: "idle" })
  else if (await ready.hasErrors()) session.setBuild({ kind: "errors" })
  else void session.run()
}

// Shared code becomes this visitor's edits of the example, and leaves the
// address bar: a reload shows the visitor's code, not the link's again
const openSharedCode = async (
  ctx: CodeContext,
  file: string,
  original: string
): Promise<string | null> => {
  if (!ctx.link.code) return null
  const shared = await decodeCode(ctx.link.code)
  window.history.replaceState(null, "", shareLink(here(), file, null))
  if (shared === null) {
    ctx.showToast("The link's code could not be read", "error")
    return null
  }
  storage.saveCode(file, shared, original)
  ctx.showToast("Opened the shared code", "success")
  return shared
}

/** The editor is up: load the code, follow edits, start the bot. */
export const onEditorReady = async (ctx: CodeContext, ready: CodeEditor) => {
  const { session } = ctx
  session.editor.current = ready
  ready.setTheme(ctx.theme)
  const file = session.latest.current.example
  const original = findExample(file)?.code ?? ""
  storage.setExample(file)
  const shared = await openSharedCode(ctx, file, original)
  ready.model.setValue(shared ?? storage.code(file) ?? original)
  ctx.setModified(ready.model.getValue() !== original)
  ready.onErrorCount(ctx.setErrorCount)
  ready.model.onDidChangeContent(() => {
    const current = findExample(session.latest.current.example)
    ctx.setModified(ready.model.getValue() !== current?.code)
    session.setBuild({ kind: "editing" })
    clearTimeout(session.restartTimer.current)
    session.restartTimer.current = setTimeout(
      () => void restartAfterEdit(session, ready),
      RESTART_DELAY_MS
    )
  })
  if (session.latest.current.mode === "virtual") void session.run()
  else {
    const token = storage.token()
    if (token) void session.connect(token)
  }
}

const canRun = (session: Session) => session.mode === "virtual" || session.real !== null

export const pickExample = (ctx: CodeContext, file: string) => {
  const { session } = ctx
  const shipped = findExample(file)
  const editor = session.editor.current
  if (!shipped || !editor) return
  saveCode(session)
  session.setExample(file)
  session.latest.current.example = file
  storage.setExample(file)
  window.history.replaceState(null, "", shareLink(here(), file, null))
  editor.model.setValue(storage.code(file) ?? shipped.code)
  ctx.dispatchLogs({ type: "note", level: "info", text: `Switched to ${file}` })
  if (canRun(session)) void session.run()
}

export const resetExample = async (ctx: CodeContext) => {
  const { session } = ctx
  const shipped = findExample(session.example)
  const confirmed = await ctx.confirm({
    title: "Reset the example?",
    description: "Your changes to this example will be replaced with its original code.",
    confirmLabel: "Reset"
  })
  const editor = session.editor.current
  if (!confirmed || !shipped || !editor) return
  storage.saveCode(shipped.file, shipped.code, shipped.code)
  editor.model.setValue(shipped.code)
  if (canRun(session)) void session.run()
}

/** Copy a link to the example, with the code in it if the visitor changed it. */
export const shareCode = async (ctx: CodeContext) => {
  const shipped = findExample(ctx.session.example)
  const code = ctx.session.editor.current?.model.getValue()
  if (!shipped || code === undefined) return
  const encoded = code === shipped.code ? null : await encodeCode(code)
  try {
    await navigator.clipboard.writeText(shareLink(here(), shipped.file, encoded))
    ctx.showToast(encoded ? "Link with your code copied" : "Link to the example copied", "success")
  } catch {
    ctx.showToast("Could not copy the link", "error")
  }
}
