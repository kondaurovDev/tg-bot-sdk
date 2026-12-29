import {
  executeTgBotMethod,
  isRetryableError,
  unwrapClientResult,
  type ClientErrorReason,
  type ClientResult,
  type ExecuteMethod,
  type ExecuteSafeMethod,
  type RetryOptions
} from "./execute"

const TG_BOT_API_URL = "https://api.telegram.org"
const DEFAULT_TIMEOUT_MS = 60_000

export interface TgClientConfig {
  bot_token: string
  base_url?: string
  /** Request timeout in milliseconds, overridable per call. Default: 60_000 */
  timeout?: number
  /**
   * Repeat a call Telegram refused for now: flood control (429, after the
   * `retry_after` it names) or a failure of its own (5xx, after a growing
   * pause). A call that got no answer is never repeated: it may have gone
   * through. Overridable per call. Default: no retries
   */
  retry?: RetryOptions
}

export interface GetFileInput {
  fileId: string
  type?: string
}

export interface TgFile {
  readonly content: ArrayBuffer
  readonly file_name: string
  readonly base64String: () => string
  readonly file: () => File
}

export interface TgBotClient {
  readonly config: Required<Omit<TgClientConfig, "retry">>
  /** Calls a Bot API method; throws `TgBotClientError` on failure */
  readonly execute: ExecuteMethod
  /** Calls a Bot API method; returns a `ClientResult` instead of throwing */
  readonly executeSafe: ExecuteSafeMethod
  /** Downloads a file by its id; throws `TgBotClientError` on failure */
  readonly getFile: (input: GetFileInput) => Promise<TgFile>
  /** Downloads a file by its id; returns a `ClientResult` instead of throwing */
  readonly getFileSafe: (input: GetFileInput) => Promise<ClientResult<TgFile>>
}

/** Base64 of raw bytes without `Buffer`: the same code runs in Node, browsers and Workers. */
const toBase64 = (bytes: Uint8Array): string => {
  let binary = ""
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

const DEFAULT_MAX_WAIT_MS = 30_000
const FIRST_PAUSE_MS = 500

/** How long to wait before the next attempt: what Telegram asked for, or a pause that doubles. */
const pauseBefore = (error: ClientErrorReason, attempt: number): number =>
  error._tag === "NotOkResponse" && error.retryAfter !== undefined
    ? error.retryAfter * 1000
    : FIRST_PAUSE_MS * 2 ** attempt

/** Resolves `true` after `ms`, or `false` as soon as the signal aborts. */
const sleep = (ms: number, signal: AbortSignal | undefined): Promise<boolean> =>
  new Promise((resolve) => {
    if (signal?.aborted) return resolve(false)
    const onAbort = () => {
      clearTimeout(timer)
      resolve(false)
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort)
      resolve(true)
    }, ms)
    signal?.addEventListener("abort", onAbort, { once: true })
  })

/** Makes the call, and again while Telegram says "not now" and the retries allow. */
const withRetry = async <T>(
  call: () => Promise<ClientResult<T>>,
  retry: RetryOptions | undefined,
  signal: AbortSignal | undefined
): Promise<ClientResult<T>> => {
  for (let attempt = 0; ; attempt += 1) {
    const result = await call()
    if (result.ok || retry === undefined || attempt >= retry.attempts) return result
    if (!isRetryableError(result.error)) return result
    const pause = pauseBefore(result.error, attempt)
    if (pause > (retry.max_wait ?? DEFAULT_MAX_WAIT_MS)) return result
    if (!(await sleep(pause, signal))) return result
  }
}

export function makeTgBotClient(config: TgClientConfig): TgBotClient {
  const tgConfig = {
    bot_token: config.bot_token,
    base_url: config.base_url ?? TG_BOT_API_URL,
    timeout: config.timeout ?? DEFAULT_TIMEOUT_MS
  }

  const executeSafe: ExecuteSafeMethod = (method, input, options) =>
    withRetry(
      () => executeTgBotMethod({ config: tgConfig, method, input, options }),
      options?.retry ?? config.retry,
      options?.signal
    )

  const execute: ExecuteMethod = (method, input, options) =>
    executeSafe(method, input, options).then(unwrapClientResult)

  const getFileSafe = async (params: GetFileInput): Promise<ClientResult<TgFile>> => {
    const response = await executeSafe("get_file", { file_id: params.fileId })

    if (!response.ok) return response

    const file_path = response.data.file_path

    if (!file_path || file_path.length === 0) {
      return {
        ok: false,
        error: { _tag: "UnableToGetFile", cause: "File path not defined" }
      }
    }

    const file_name = file_path.replaceAll("/", "-")
    const url = `${tgConfig.base_url}/file/bot${tgConfig.bot_token}/${file_path}`

    let content: ArrayBuffer
    try {
      content = await fetch(url, {
        signal: AbortSignal.timeout(tgConfig.timeout)
      }).then((_) => _.arrayBuffer())
    } catch (cause) {
      return { ok: false, error: { _tag: "UnableToGetFile", cause } }
    }

    const base64String = () => toBase64(new Uint8Array(content))
    const file = () =>
      new File([content], file_name, params.type ? { type: params.type } : undefined)

    return {
      ok: true,
      data: { content, file_name, base64String, file }
    }
  }

  const getFile = (params: GetFileInput): Promise<TgFile> =>
    getFileSafe(params).then(unwrapClientResult)

  return {
    config: tgConfig,
    execute,
    executeSafe,
    getFile,
    getFileSafe
  }
}
