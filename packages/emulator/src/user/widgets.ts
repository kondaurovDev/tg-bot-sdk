/**
 * @module user-widgets
 * A widget's `TelegramWidget.request()`: the bot gets a `widget_query`, the
 * widget gets the bot's answer, or `NOT_ALLOWED` / `BUSY` / `TIMEOUT`.
 */
import type { WidgetRequestOptions, WidgetRequestOutcome } from "../emulator/types"
import type { EmulatorState } from "../state/state"

const checkSize = (data: string): void => {
  const size = new TextEncoder().encode(data).byteLength
  if (size < 1 || size > 64) {
    throw new TypeError(`widgetRequest: data must be 1-64 bytes, got ${size}`)
  }
}

interface Query {
  id: string
  message_id: number
  data: string
  widget_id: string | undefined
}

/** Parks the query until the bot answers it or the timeout elapses. */
const awaitAnswer = (
  state: EmulatorState,
  query: Query,
  timeout: number
): Promise<WidgetRequestOutcome> => {
  state.busyWidgets.add(query.message_id)
  return new Promise((resolve) => {
    const finish = (outcome: WidgetRequestOutcome) => {
      clearTimeout(timer)
      state.widgetQueries.delete(query.id)
      state.busyWidgets.delete(query.message_id)
      resolve(outcome)
    }
    const timer = setTimeout(() => finish({ ok: false, code: "TIMEOUT" }), timeout)
    state.widgetQueries.set(query.id, finish)
    state.pushUpdate({
      widget_query: {
        id: query.id,
        from: state.user,
        chat: state.chat,
        message_id: query.message_id,
        chat_instance: String(state.chat.id),
        type: { type: "data" },
        data: query.data,
        ...(query.widget_id ? { widget_id: query.widget_id } : {})
      }
    })
  })
}

export const widgetRequest =
  (state: EmulatorState) =>
  (
    message_id: number,
    data: string,
    options: WidgetRequestOptions = {}
  ): Promise<WidgetRequestOutcome> => {
    const message = state.messages.find((m) => m.message_id === message_id)
    if (!message?.widget) throw new Error(`widgetRequest: message ${message_id} has no widget`)
    checkSize(data)
    const meta = state.widgetMeta.get(message_id)
    if (!meta?.allow_queries) return Promise.resolve({ ok: false, code: "NOT_ALLOWED" })
    if (state.busyWidgets.has(message_id)) return Promise.resolve({ ok: false, code: "BUSY" })
    const id = `emu-widget-query-${state.nextWidgetQueryId++}`
    return awaitAnswer(
      state,
      { id, message_id, data, widget_id: meta.widget_id },
      options.timeout ?? 15_000
    )
  }
