import type { Api } from "../api/index"

import type { TgClientConfig } from "./client"

// --- result ---

export type ClientErrorReason =
  | {
      _tag: "NotOkResponse"
      errorCode?: number
      details?: string
      /** Seconds Telegram asks to wait before the call is repeated (flood control, 429) */
      retryAfter?: number
    }
  | { _tag: "UnexpectedResponse"; response: unknown }
  | { _tag: "ClientInternalError"; cause: unknown }
  | { _tag: "RequestTimeout"; timeoutMs: number }
  | { _tag: "UnableToGetFile"; cause: unknown }
  | { _tag: "BotHandlerError"; cause: unknown }
  | {
      _tag: "NotJsonResponse"
      response: unknown
      /** The HTTP status of the answer: a gateway in front of Telegram sends a page of its own */
      status?: number
    }

export type ClientResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: ClientErrorReason }

/** A failed call in one line, for a log or an error message. */
export const describeClientError = (reason: ClientErrorReason): string => {
  switch (reason._tag) {
    case "NotOkResponse":
      return [
        "Telegram API returned an error",
        reason.errorCode != null ? ` (${reason.errorCode})` : "",
        reason.details ? `: ${reason.details}` : ""
      ].join("")
    case "RequestTimeout":
      return `Request timed out after ${reason.timeoutMs}ms`
    case "NotJsonResponse":
      return [
        "Telegram API returned a non-JSON response",
        reason.status != null ? ` (${reason.status})` : ""
      ].join("")
    case "UnexpectedResponse":
      return "Telegram API returned a response of unexpected shape"
    case "ClientInternalError":
      return "Request to Telegram API failed"
    case "UnableToGetFile":
      return "Unable to download file"
    case "BotHandlerError":
      return "Bot handler failed"
  }
}

/**
 * The status an answer came with: Telegram's `error_code`, or the HTTP status
 * of an answer that was not JSON. `undefined` when there was no answer at all
 * (a timeout, a dropped connection) and for errors that are not a call's.
 */
export const clientErrorStatus = (reason: ClientErrorReason): number | undefined => {
  if (reason._tag === "NotOkResponse") return reason.errorCode
  return reason._tag === "NotJsonResponse" ? reason.status : undefined
}

/**
 * Whether the same call may succeed later: Telegram answered that it is busy
 * (429) or failing itself (5xx).
 *
 * Only an answer counts. After a timeout or a dropped connection the call may
 * have gone through, and repeating it would send a message twice.
 */
export const isRetryableError = (reason: ClientErrorReason): boolean => {
  const status = clientErrorStatus(reason)
  return status !== undefined && (status === 429 || status >= 500)
}

export class TgBotClientError extends Error {
  constructor(readonly reason: ClientErrorReason) {
    super(describeClientError(reason), "cause" in reason ? { cause: reason.cause } : undefined)
    this.name = "TgBotClientError"
  }
}

export const unwrapClientResult = <T>(result: ClientResult<T>): T => {
  if (!result.ok) throw new TgBotClientError(result.error)
  return result.data
}

// --- guards ---

export interface FileContent {
  file_content: Uint8Array<ArrayBuffer>
  file_name: string
}

const isFileContent = (input: unknown): input is FileContent =>
  typeof input === "object" &&
  input != null &&
  "file_content" in input &&
  input.file_content instanceof Uint8Array &&
  "file_name" in input &&
  typeof input.file_name === "string"

interface TgBotApiResponseSchema {
  ok: boolean
  error_code?: number
  description?: string
  parameters?: unknown
  result?: unknown
}

/** `parameters.retry_after` of a refused call, when Telegram sent one. */
const retryAfterOf = (parameters: unknown): number | undefined =>
  typeof parameters === "object" &&
  parameters !== null &&
  "retry_after" in parameters &&
  typeof parameters.retry_after === "number"
    ? parameters.retry_after
    : undefined

const isTgBotApiResponse = (input: unknown): input is TgBotApiResponseSchema =>
  typeof input === "object" && input != null && "ok" in input && typeof input.ok === "boolean"

const isTimeoutError = (cause: unknown): boolean =>
  cause instanceof DOMException && cause.name === "TimeoutError"

// --- message effects ---

export const MESSAGE_EFFECTS = {
  "🔥": "5104841245755180586",
  "👍": "5107584321108051014",
  "👎": "5104858069142078462",
  "❤️": "5159385139981059251",
  "🎉": "5046509860389126442",
  "💩": "5046589136895476101"
} as const

export type MessageEffect = keyof typeof MESSAGE_EFFECTS

const isMessageEffect = (input: unknown): input is MessageEffect => {
  return typeof input === "string" && input in MESSAGE_EFFECTS
}

export const messageEffectIdCodes: MessageEffect[] =
  Object.keys(MESSAGE_EFFECTS).filter(isMessageEffect)

/** Replaces an emoji `message_effect_id` with the identifier Telegram expects. */
const resolveMessageEffect = (input: object): object =>
  "message_effect_id" in input && isMessageEffect(input.message_effect_id)
    ? { ...input, message_effect_id: MESSAGE_EFFECTS[input.message_effect_id] }
    : input

// --- execute ---

const snakeToCamel = (str: string): string => {
  return str.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase())
}

type WithMessageEffect<T> = T extends { message_effect_id?: string }
  ? Omit<T, "message_effect_id"> & { message_effect_id?: MessageEffect | (string & {}) }
  : T

/** When a call is repeated after Telegram refused it for now; see {@link isRetryableError}. */
export interface RetryOptions {
  /** How many more times the call is made after the first */
  attempts: number
  /**
   * The longest wait before an attempt, in milliseconds. A longer
   * `retry_after` ends the retries with that error. Default: 30_000
   */
  max_wait?: number
}

export interface ExecuteOptions {
  /** Per-call timeout in milliseconds, overrides the client-level `timeout` */
  timeout?: number
  /** Per-call retries, overrides the client-level `retry` */
  retry?: RetryOptions
  /** External abort signal, combined with the timeout signal */
  signal?: AbortSignal
}

/**
 * Input of a Bot API method as the client accepts it: the generated
 * parameters, with `message_effect_id` also taking an emoji from
 * {@link MESSAGE_EFFECTS}.
 */
export type MethodInput<M extends keyof Api> = WithMessageEffect<Parameters<Api[M]>[0]>

/** Calls a Bot API method; throws {@link TgBotClientError} on failure */
export type ExecuteMethod = <M extends keyof Api>(
  method: M,
  input: MethodInput<M>,
  options?: ExecuteOptions
) => Promise<ReturnType<Api[M]>>

/** Calls a Bot API method; returns a {@link ClientResult} instead of throwing */
export type ExecuteSafeMethod = <M extends keyof Api>(
  method: M,
  input: MethodInput<M>,
  options?: ExecuteOptions
) => Promise<ClientResult<ReturnType<Api[M]>>>

export async function executeTgBotMethod<M extends keyof Api>(params: {
  config: Required<Omit<TgClientConfig, "retry">>
  method: M
  input: MethodInput<M>
  options?: ExecuteOptions | undefined
}): Promise<ClientResult<ReturnType<Api[M]>>> {
  const { config, method, input, options } = params

  const timeoutMs = options?.timeout ?? config.timeout
  const timeoutSignal = AbortSignal.timeout(timeoutMs)
  const signal = options?.signal ? AbortSignal.any([timeoutSignal, options.signal]) : timeoutSignal

  let httpResponse: Response
  try {
    httpResponse = await fetch(
      `${config.base_url}/bot${config.bot_token}/${snakeToCamel(method)}`,
      {
        body: makePayload(resolveMessageEffect(input)) ?? null,
        method: "POST",
        signal
      }
    )
  } catch (cause) {
    if (isTimeoutError(cause)) {
      return { ok: false, error: { _tag: "RequestTimeout", timeoutMs } }
    }
    return { ok: false, error: { _tag: "ClientInternalError", cause } }
  }

  let response: unknown
  try {
    response = await httpResponse.json()
  } catch {
    return {
      ok: false,
      error: { _tag: "NotJsonResponse", response: httpResponse, status: httpResponse.status }
    }
  }

  if (!isTgBotApiResponse(response)) {
    return { ok: false, error: { _tag: "UnexpectedResponse", response } }
  }

  if (!httpResponse.ok || !response.ok) {
    const retryAfter = retryAfterOf(response.parameters)
    return {
      ok: false,
      error: {
        _tag: "NotOkResponse",
        ...(response.error_code ? { errorCode: response.error_code } : {}),
        ...(response.description ? { details: response.description } : {}),
        ...(retryAfter !== undefined ? { retryAfter } : {})
      }
    }
  }

  // Wire boundary: the shape of `result` is Telegram's contract for the method,
  // not something this client validates.
  // oxlint-disable-next-line typescript/consistent-type-assertions
  return { ok: true, data: response.result as ReturnType<Api[M]> }
}

/** A file the client uploads: raw bytes with a name, or a `Blob` / `File`. */
const isUpload = (value: unknown): value is FileContent | Blob =>
  value instanceof Blob || isFileContent(value)

/**
 * The multipart body of a call. Scalars become text fields, a file passed as a
 * parameter becomes a file part, and any other object is sent as JSON.
 *
 * A file nested inside an object — an album item, a sticker, a profile photo —
 * can't travel inside JSON. It becomes a part of its own named `file<N>`, and
 * the JSON carries `"attach://file<N>"` in its place, which is how the Bot API
 * expects such uploads.
 */
export const makePayload = (body: object): FormData | undefined => {
  const entries = Object.entries(body)

  if (entries.length === 0) return undefined

  const result = new FormData()

  const appendFile = (name: string, file: FileContent | Blob) => {
    if (file instanceof Blob) result.append(name, file)
    else result.append(name, new Blob([file.file_content]), file.file_name)
  }

  let attached = 0
  const withAttachments = (value: unknown): unknown => {
    if (isUpload(value)) {
      const name = `file${attached++}`
      appendFile(name, value)
      return `attach://${name}`
    }
    if (Array.isArray(value)) return value.map(withAttachments)
    if (typeof value === "object" && value !== null) {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, withAttachments(v)]))
    }
    return value
  }

  for (const [key, value] of entries) {
    if (value == null) continue

    if (typeof value !== "object") {
      result.append(key, `${value}`)
    } else if (isUpload(value)) {
      appendFile(key, value)
    } else {
      result.append(key, JSON.stringify(withAttachments(value)))
    }
  }

  return result
}
