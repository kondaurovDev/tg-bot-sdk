/**
 * @module methods-widgets
 * HTML widgets (Bot API 10.4): sending static and shared widgets, answering
 * the requests a widget sends, and changing a widget's state. The emulator
 * models the production setup — widgets in the private chat with the bot,
 * protected content, no forwards — and checks the documented size limits.
 * The compressed-size limit (4096 bytes after zlib) is not checked.
 */
import type {
  AnswerWidgetQueryInput,
  EditMessageWidgetDataInput,
  EditSharedWidgetDataInput,
  Message,
  SendSharedWidgetInput,
  SendWidgetInput,
  Widget
} from "tsgram/api"

import { captionFields, outgoingBase } from "../message/outgoing"
import { EmulatorApiError } from "../state/errors"
import type { EmulatorState, WidgetMeta } from "../state/state"
import {
  byteLength,
  checkBytes,
  checkData,
  nextValue,
  setMessageData,
  setSharedPublicData
} from "./widget-data"

const sendWidgetMessage = (
  state: EmulatorState,
  input: SendWidgetInput | SendSharedWidgetInput,
  widget: Widget,
  meta: WidgetMeta
): Message => {
  state.clearDraft()
  const message = state.storeMessage({
    ...outgoingBase(state, input),
    ...captionFields(input),
    widget,
    // In production a widget message is protected content: it can't be forwarded
    has_protected_content: true,
    ...(input.show_caption_above_media ? { show_caption_above_media: true } : {})
  })
  state.widgetMeta.set(message.message_id, meta)
  return message
}

/** A widget sent with `is_shared` is registered under a new id. */
const registerShared = (state: EmulatorState, input: SendWidgetInput, look: Partial<Widget>) => {
  if (!input.is_shared) return undefined
  const widget_id = `emu-widget-${state.nextWidgetId++}`
  state.sharedWidgets.set(widget_id, {
    widget_id,
    html: input.html,
    ...look,
    ...(input.public_data ? { public_data: input.public_data } : {}),
    allow_queries: input.allow_queries ?? false
  })
  return widget_id
}

export const sendWidget =
  (state: EmulatorState) =>
  (input: SendWidgetInput): Message => {
    checkBytes("html", input.html, 1, 32768)
    checkData(input)
    const size = {
      ...(input.width !== undefined ? { width: input.width } : {}),
      ...(input.height !== undefined ? { height: input.height } : {})
    }
    const widget_id = registerShared(state, input, size)
    const widget: Widget = {
      html: input.html,
      ...size,
      ...(input.public_data ? { public_data: input.public_data } : {}),
      ...(input.chat_data ? { chat_data: input.chat_data } : {}),
      ...(widget_id ? { id: widget_id } : {})
    }
    const allow_queries = input.allow_queries ?? false
    return sendWidgetMessage(state, input, widget, {
      allow_queries,
      ...(widget_id ? { widget_id } : {})
    })
  }

const findShared = (state: EmulatorState, widget_id: string) => {
  const shared = state.sharedWidgets.get(widget_id)
  if (!shared) throw new EmulatorApiError(400, "Bad Request: widget not found")
  return shared
}

export const sendSharedWidget =
  (state: EmulatorState) =>
  (input: SendSharedWidgetInput): Message => {
    const { widget_id, allow_queries, ...look } = findShared(state, input.widget_id)
    checkData(input)
    const chat = input.chat_data ? { chat_data: input.chat_data } : {}
    return sendWidgetMessage(
      state,
      input,
      { ...look, id: widget_id, ...chat },
      { allow_queries, widget_id }
    )
  }

export const answerWidgetQuery =
  (state: EmulatorState) =>
  (input: AnswerWidgetQueryInput): boolean => {
    const resolve = state.widgetQueries.get(input.widget_query_id)
    if (!resolve) {
      throw new EmulatorApiError(
        400,
        "Bad Request: query is too old and response timeout expired or query ID is invalid"
      )
    }
    state.widgetQueries.delete(input.widget_query_id)
    if (input.data !== undefined && byteLength(input.data) > 1024) {
      // The answer never reaches the widget
      resolve({ ok: false, code: "INVALID_ANSWER" })
      checkBytes("data", input.data, 0, 1024)
    }
    resolve({ ok: true, result: input.data ?? null })
    state.emit({
      type: "widget_answered",
      widget_query_id: input.widget_query_id,
      ...(input.data !== undefined ? { data: input.data } : {})
    })
    return true
  }

const notModified = () => new EmulatorApiError(400, "Bad Request: message is not modified")

export const editMessageWidgetData =
  (state: EmulatorState) =>
  (input: EditMessageWidgetDataInput): boolean => {
    if (input.inline_message_id !== undefined) {
      throw new EmulatorApiError(400, "Bad Request: inline messages are not emulated")
    }
    const message = state.findMessage("edit", input.message_id)
    const widget = message.widget
    if (!widget) throw new EmulatorApiError(400, "Bad Request: the message has no widget")
    checkData(input)
    const public_data = nextValue(widget.public_data, input.public_data)
    const chat_data = nextValue(widget.chat_data, input.chat_data)
    if (public_data === widget.public_data && chat_data === widget.chat_data) throw notModified()
    if (widget.id && public_data !== widget.public_data) {
      setSharedPublicData(state, widget.id, public_data)
    }
    setMessageData(state, message, { public_data, chat_data })
    return true
  }

export const editSharedWidgetData =
  (state: EmulatorState) =>
  (input: EditSharedWidgetDataInput): boolean => {
    const shared = findShared(state, input.widget_id)
    checkData(input)
    if (input.cache_time !== undefined && (input.cache_time < 5 || input.cache_time > 3600)) {
      throw new EmulatorApiError(400, "Bad Request: cache_time must be 5-3600")
    }
    const public_data = nextValue(shared.public_data, input.public_data)
    if (public_data === shared.public_data) throw notModified()
    setSharedPublicData(state, input.widget_id, public_data)
    return true
  }

export const widgetMethods = (state: EmulatorState) => ({
  send_widget: sendWidget(state),
  send_shared_widget: sendSharedWidget(state),
  answer_widget_query: answerWidgetQuery(state),
  edit_message_widget_data: editMessageWidgetData(state),
  edit_shared_widget_data: editSharedWidgetData(state)
})
