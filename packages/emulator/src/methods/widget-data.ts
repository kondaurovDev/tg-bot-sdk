/**
 * @module methods-widget-data
 * A widget's data: the documented byte limits, and how new public and chat
 * data replace the old in one message or, for a shared widget, in every
 * message that shows it.
 */
import type { Message, Widget } from "tsgram/api"

import { EmulatorApiError } from "../state/errors"
import type { EmulatorState } from "../state/state"

export const byteLength = (value: string): number => new TextEncoder().encode(value).byteLength

/** Throws the 400 the API answers when a string is outside its byte limits. */
export const checkBytes = (field: string, value: string | undefined, min: number, max: number) => {
  if (value === undefined) return
  const size = byteLength(value)
  if (size < min || size > max) {
    throw new EmulatorApiError(
      400,
      `Bad Request: ${field} must be ${min}-${max} bytes, got ${size}`
    )
  }
}

export const checkData = (input: { public_data?: string; chat_data?: string }) => {
  checkBytes("public_data", input.public_data, 0, 1024)
  checkBytes("chat_data", input.chat_data, 0, 1024)
}

/** An empty string removes the value; `undefined` keeps it. */
export const nextValue = (current: string | undefined, update: string | undefined) => {
  if (update === undefined) return current
  return update === "" ? undefined : update
}

export interface WidgetData {
  public_data: string | undefined
  chat_data: string | undefined
}

const withData = (widget: Widget, data: WidgetData): Widget => {
  const { public_data: _p, chat_data: _c, ...rest } = widget
  return {
    ...rest,
    ...(data.public_data !== undefined ? { public_data: data.public_data } : {}),
    ...(data.chat_data !== undefined ? { chat_data: data.chat_data } : {})
  }
}

/** Change the data of one message's widget and tell listeners. */
export const setMessageData = (state: EmulatorState, message: Message, data: WidgetData) => {
  if (!message.widget) return
  message.widget = withData(message.widget, data)
  state.emit({
    type: "widget_data_changed",
    message_id: message.message_id,
    widget: message.widget
  })
}

/** A shared widget's public data is the same in every message that shows it. */
export const setSharedPublicData = (
  state: EmulatorState,
  widget_id: string,
  public_data: string | undefined
) => {
  const shared = state.sharedWidgets.get(widget_id)
  if (shared) {
    const { public_data: _old, ...rest } = shared
    state.sharedWidgets.set(widget_id, {
      ...rest,
      ...(public_data !== undefined ? { public_data } : {})
    })
  }
  for (const message of state.messages) {
    if (message.widget?.id === widget_id) {
      setMessageData(state, message, { public_data, chat_data: message.widget.chat_data })
    }
  }
}
