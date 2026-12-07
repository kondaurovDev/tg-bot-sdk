/**
 * @module bot-actions
 * Carrying out a handler's response: each action is an API call, a message
 * to send to the update's chat, a streamed reply, or an `orElse` attempt
 * with its fallback. Queries the response leaves unanswered get an empty
 * answer first.
 */
import type { Api } from "../api/index"
import type { ClientErrorReason, TgBotClient } from "../client/index"
import type { PollSettings } from "./polling"
import type {
  BotAction,
  BotApiCall,
  BotLogger,
  BotResponse,
  BotResult,
  ExtractedUpdate,
  HandleResult
} from "./types"
import { resolveChatId, resolveWidgetQueryId } from "./types"

/** What processing an update needs besides the update: the client, the settings, the log. */
export interface ProcessorEnv {
  client: TgBotClient
  settings: PollSettings
  log: BotLogger
  onHandleResult?: ((result: HandleResult) => void) | undefined
}

/** The call that answers a query update with no text or data, if the update is one. */
const emptyAnswerFor = (update: ExtractedUpdate): BotApiCall | undefined => {
  if (update.type === "callback_query") {
    return { method: "answer_callback_query", params: { callback_query_id: update.payload.id } }
  }
  const widget_query_id = resolveWidgetQueryId(update)
  return widget_query_id
    ? { method: "answer_widget_query", params: { widget_query_id } }
    : undefined
}

/** The calls a response makes, those inside `orElse` included (not its fallback). */
const callsOf = (actions: readonly BotAction[]): BotApiCall[] =>
  actions.flatMap((action) => {
    if ("call" in action) return [action.call]
    if ("attempt" in action) return callsOf(action.attempt.actions)
    return []
  })

/**
 * A query must be answered: a `callback_query` or the tapped button keeps
 * spinning, a widget request or the widget gets `TIMEOUT`. When a handler
 * responds to one without answering it, prepend an empty answer.
 */
export const withAutoAnswer = (
  update: ExtractedUpdate,
  response: BotResponse
): readonly BotAction[] => {
  const answer = emptyAnswerFor(update)
  if (!answer || response.isEmpty) return response.actions
  const alreadyAnswered = callsOf(response.actions).some((call) => call.method === answer.method)
  return alreadyAnswered ? response.actions : [{ call: answer }, ...response.actions]
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// Draft ids must be non-zero; reusing one animates the update in place,
// so each stream gets its own id.
let nextStreamDraftId = 1

type StreamAction = Extract<BotAction, { stream: unknown }>["stream"]

/** One draft per chunk, paced by `interval_ms`; the accumulated text, or "" if nothing came. */
const streamDrafts = async (
  stream: StreamAction,
  target: { chat_id: number; draft_id: number },
  env: ProcessorEnv
): Promise<string> => {
  const { source, options } = stream
  const interval = options?.interval_ms ?? 200
  const chunks = typeof source === "string" ? source.split(/(?<=\s)/) : source
  let buffer = ""
  try {
    for await (const chunk of chunks) {
      buffer += chunk
      await env.client.executeSafe("send_message_draft", { ...target, text: buffer })
      if (interval > 0) await delay(interval)
    }
  } catch (error) {
    env.log.warn("stream source failed", error instanceof Error ? error.message : error)
  }
  return buffer
}

/**
 * Execute a `ctx.stream` action: "Thinking…" placeholder, a
 * `send_message_draft` per chunk, then the final `send_message` with the
 * accumulated text. Draft failures are not fatal: against a Bot API without
 * drafts the final message still goes out.
 */
const executeStream = async (
  stream: StreamAction,
  update: ExtractedUpdate,
  env: ProcessorEnv
): Promise<void> => {
  const chat_id = resolveChatId(update.payload)
  if (chat_id === undefined) {
    env.log.warn("cannot stream response: update has no chat", { updateType: update.type })
    return
  }
  const draft_id = nextStreamDraftId++
  await env.client.executeSafe("send_message_draft", { chat_id, draft_id })
  const text = await streamDrafts(stream, { chat_id, draft_id }, env)
  if (text.length === 0) return
  const { options } = stream
  const result = await env.client.executeSafe("send_message", {
    chat_id,
    text,
    ...(options?.parse_mode ? { parse_mode: options.parse_mode } : {}),
    ...(options?.reply_markup ? { reply_markup: options.reply_markup } : {})
  })
  if (!result.ok) env.log.warn("failed to finalize stream", result.error)
}

/**
 * `{ type: "message", … }` → a `send_message` call with the chat filled in.
 * `send_<type>` is a real method by construction of `BotResult`, but the
 * compiler cannot follow a method name assembled from a prefix.
 */
const toSendCall = ({ type, ...params }: BotResult, chat_id: number): BotApiCall =>
  // oxlint-disable-next-line typescript/consistent-type-assertions
  ({ method: `send_${type}`, params: { ...params, chat_id } }) as BotApiCall

/** Generic in the method, so the name and its parameters stay the same type. */
const executeCall = async <K extends keyof Api>(
  call: BotApiCall<K>,
  env: ProcessorEnv
): Promise<ClientErrorReason | undefined> => {
  const result = await env.client.executeSafe(call.method, call.params)
  if (!result.ok) {
    env.log.warn(`failed to execute ${call.method}`, result.error)
    return result.error
  }
  if (env.settings.log_level === "debug") {
    env.log.debug(`bot response (${call.method})`, result.data)
  }
  return undefined
}

/** Run actions in order; the first failed call stops them and is returned. */
export const executeActions = async (
  actions: readonly BotAction[],
  update: ExtractedUpdate,
  env: ProcessorEnv
): Promise<ClientErrorReason | undefined> => {
  for (const action of actions) {
    const error = await executeAction(action, update, env)
    if (error) return error
  }
  return undefined
}

type AttemptAction = Extract<BotAction, { attempt: unknown }>["attempt"]

/** The failure is handled by the fallback: it does not stop what follows. */
const executeAttempt = async (
  attempt: AttemptAction,
  update: ExtractedUpdate,
  env: ProcessorEnv
): Promise<undefined> => {
  const error = await executeActions(attempt.actions, update, env)
  if (!error) return undefined
  let fallback: BotResponse
  try {
    fallback = attempt.fallback(error)
  } catch (cause) {
    env.log.error("orElse fallback threw", cause)
    return undefined
  }
  await executeActions(fallback.actions, update, env)
  return undefined
}

export const executeAction = async (
  action: BotAction,
  update: ExtractedUpdate,
  env: ProcessorEnv
): Promise<ClientErrorReason | undefined> => {
  if ("stream" in action) {
    await executeStream(action.stream, update, env)
    return undefined
  }
  if ("call" in action) return executeCall(action.call, env)
  if ("attempt" in action) return executeAttempt(action.attempt, update, env)
  const chat_id = resolveChatId(update.payload)
  if (chat_id === undefined) {
    env.log.warn("cannot send response: update has no chat", { updateType: update.type })
    return undefined
  }
  return executeCall(toSendCall(action.send, chat_id), env)
}

export const describeResponseType = (response: BotResponse): string | undefined => {
  let first = response.actions[0]
  while (first && "attempt" in first) first = first.attempt.actions[0]
  if (!first) return undefined
  if ("stream" in first) return "stream"
  return "send" in first ? first.send.type : first.call.method
}
