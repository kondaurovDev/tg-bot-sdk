/**
 * @module connect
 * Connecting a real bot: the token must name a bot, and polling needs its
 * webhook gone, which the visitor confirms first.
 */
import type { ConfirmOptions, ToastKind } from "../playground/dialogs"
import type { LogsAction } from "../console/logs"
import { deleteWebhook, getBotName, getWebhook, type WebhookInfo } from "./telegram"

export interface ConnectDeps {
  showToast(text: string, kind: ToastKind): void
  confirm(options: ConfirmOptions): Promise<boolean>
  dispatchLogs(action: LogsAction): void
}

/** Ask, then delete the webhook; `false` when it stays. */
const removeWebhook = async (
  token: string,
  webhook: WebhookInfo,
  deps: ConnectDeps
): Promise<boolean> => {
  deps.dispatchLogs({ type: "note", level: "warn", text: `Webhook set: ${webhook.url}` })
  const remove = await deps.confirm({
    title: "Webhook detected",
    description:
      `This bot has an active webhook:\n${webhook.url}\n` +
      `Pending updates: ${webhook.pending}\n\n` +
      "Polling won't work while a webhook is set.",
    confirmLabel: "Delete webhook"
  })
  if (!remove) return false
  if (!(await deleteWebhook(token))) {
    deps.showToast("Failed to delete webhook", "error")
    return false
  }
  deps.showToast("Webhook deleted", "success")
  return true
}

/** The bot's name once it can poll, or `null` (the visitor was told why, or declined). */
export const checkToken = async (token: string, deps: ConnectDeps): Promise<string | null> => {
  try {
    const [name, webhook] = await Promise.all([getBotName(token), getWebhook(token)])
    if (!name) {
      deps.showToast("Invalid bot token", "error")
      return null
    }
    if (webhook && !(await removeWebhook(token, webhook, deps))) return null
    return name
  } catch (error) {
    deps.showToast(`Connection failed: ${String(error)}`, "error")
    return null
  }
}
