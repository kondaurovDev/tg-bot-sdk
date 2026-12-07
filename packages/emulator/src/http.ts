/**
 * @module http
 * The emulator over HTTP: a `fetch`-shaped handler that answers the way
 * `api.telegram.org` does, so a bot built with any library — grammY,
 * Telegraf, a hand-written client — runs against the emulator by pointing
 * its API root here (`serve` in `node.ts`) or by using it as its `fetch`.
 *
 * - `POST|GET /bot<token>/<method>`: the method in any case, with or without
 *   underscores (`sendMessage`, `send_message`); `/bot<token>/test/<method>`
 *   (the test environment) works the same. The token is not checked.
 * - Parameters from the query string and from a JSON, urlencoded or
 *   multipart body. Multipart and urlencoded values are strings on the wire:
 *   JSON objects and arrays are parsed, ids, numbers and booleans are read
 *   back by the field's name, file parts stay `File`s and `attach://<name>`
 *   references are replaced by their part.
 * - The answer is `{ ok: true, result }` or `{ ok: false, error_code,
 *   description }`, with the error code as the HTTP status.
 * - `GET /file/bot<token>/<file_path>` serves the bytes behind `get_file`.
 */
import type { Api } from "tsgram/api"
import type { MethodInput, TgBotClient } from "tsgram/client"

import type { EmulatorState } from "./state"

/** The shape of the global `fetch`, so the handler can stand in for it. */
export type EmulatorFetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>

type Params = Record<string, unknown>

const METHOD_PATH = /^\/bot[^/]+\/(?:test\/)?([A-Za-z_]+)\/?$/
const FILE_PATH = /^\/file\/bot[^/]+\/(?:test\/)?(.+)$/

/** `sendMessage`, `send_message`, `SENDMESSAGE` → one key. */
const normalize = (name: string): string => name.replaceAll("_", "").toLowerCase()

/** Fields whose value is free text: never read back as a number or a boolean. */
const TEXT_FIELDS = new Set([
  "text",
  "caption",
  "query",
  "title",
  "description",
  "short_description",
  "name",
  "question",
  "explanation",
  "data",
  "payload",
  "emoji",
  "first_name",
  "last_name",
  "address",
  "phone_number",
  "vcard",
  "file_name",
  "url",
  "custom_title",
  "start_parameter"
])

const NUMBER = /^-?\d+(?:\.\d+)?$/

/**
 * A multipart or urlencoded value: everything arrives as a string, so it is
 * read back the way the field would have been sent as JSON.
 */
const coerce = (field: string, value: string): unknown => {
  const first = value.trimStart()[0]
  if (first === "{" || first === "[") {
    try {
      return JSON.parse(value)
    } catch {
      return value
    }
  }
  if (TEXT_FIELDS.has(field)) return value
  if (value === "true") return true
  if (value === "false") return false
  if (NUMBER.test(value)) return Number(value)
  return value
}

const isRecord = (value: unknown): value is Params =>
  value !== null && typeof value === "object" && !Array.isArray(value)

/** Replaces `attach://<name>` strings anywhere in a value with the uploaded part. */
const resolveAttachments = (value: unknown, files: ReadonlyMap<string, File>): unknown => {
  if (typeof value === "string" && value.startsWith("attach://")) {
    return files.get(value.slice("attach://".length)) ?? value
  }
  if (Array.isArray(value)) return value.map((item) => resolveAttachments(item, files))
  if (isRecord(value) && !(value instanceof Blob)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, resolveAttachments(item, files)])
    )
  }
  return value
}

const readParams = async (request: Request, url: URL): Promise<Params> => {
  const params: Params = {}
  for (const [key, value] of url.searchParams) params[key] = coerce(key, value)
  if (request.method === "GET" || request.method === "HEAD") return params

  const type = request.headers.get("content-type") ?? ""
  if (type.includes("application/json")) {
    const text = await request.text()
    if (text.trim() === "") return params
    const body: unknown = JSON.parse(text)
    return isRecord(body) ? { ...params, ...body } : params
  }
  if (type.includes("multipart/form-data") || type.includes("application/x-www-form-urlencoded")) {
    const form = await request.formData()
    const files = new Map<string, File>()
    for (const [key, value] of form) {
      if (typeof value === "string") params[key] = coerce(key, value)
      else {
        files.set(key, value)
        params[key] = value
      }
    }
    const resolved = resolveAttachments(params, files)
    return isRecord(resolved) ? resolved : params
  }
  return params
}

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" }
  })

const failure = (error_code: number, description: string): Response =>
  json(
    { ok: false, error_code, description },
    error_code >= 400 && error_code < 600 ? error_code : 500
  )

type AbortLike = {
  aborted: boolean
  addEventListener: (type: "abort", listener: () => void) => void
}

const isAbortLike = (value: unknown): value is AbortLike =>
  value !== null &&
  typeof value === "object" &&
  "aborted" in value &&
  typeof value.aborted === "boolean" &&
  "addEventListener" in value &&
  typeof value.addEventListener === "function"

/**
 * A native `AbortSignal` for the caller's: grammY in Node passes one from the
 * `abort-controller` polyfill, which `new Request` refuses.
 */
const toNativeSignal = (signal: unknown): AbortSignal | null => {
  if (signal instanceof AbortSignal) return signal
  if (!isAbortLike(signal)) return null
  const controller = new AbortController()
  if (signal.aborted) controller.abort()
  else signal.addEventListener("abort", () => controller.abort())
  return controller.signal
}

/**
 * What a library hands to `fetch`, made acceptable to `new Request`: a native
 * signal, and `duplex` for a stream body (grammY's multipart: a web stream,
 * or in Node an async iterable). The DOM types do not list `duplex` yet; a
 * returned object, not a literal at the call, passes it on. Other bodies
 * ignore it.
 */
const normalizeInit = (init: RequestInit) => ({
  ...init,
  signal: toNativeSignal(init.signal),
  ...(init.body ? { duplex: "half" } : {})
})

/**
 * Rejects when the caller aborts, as `fetch` does: a library stopping its
 * polling loop aborts the pending long poll and waits for it to settle.
 */
const abortable = (work: Promise<Response>, signal: AbortSignal): Promise<Response> => {
  if (signal.aborted) return Promise.reject(signal.reason)
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(signal.reason)
    signal.addEventListener("abort", onAbort, { once: true })
    work.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort))
  })
}

export const makeHttpHandler = (
  state: EmulatorState,
  client: TgBotClient,
  methodNames: readonly string[]
): EmulatorFetch => {
  const byKey = new Map(methodNames.map((name) => [normalize(name), name]))
  const supported = new Set(methodNames)

  /** Guards the name taken off the wire before it is used as a method. */
  const isMethod = (name: string): name is keyof Api => supported.has(name)

  const callMethod = async (request: Request, url: URL, wireName: string): Promise<Response> => {
    const method = byKey.get(normalize(wireName))
    if (method === undefined || !isMethod(method))
      return failure(404, "Not Found: method not found")

    let params: Params
    try {
      params = await readParams(request, url)
    } catch {
      return failure(400, "Bad Request: can't parse request parameters")
    }

    // The parameters come off the wire: like the real server, the handlers
    // read them leniently at runtime, which no static type can describe.
    // oxlint-disable-next-line typescript/consistent-type-assertions
    const result = await client.executeSafe(method, params as MethodInput<typeof method>)
    if (result.ok) return json({ ok: true, result: result.data })
    const error = result.error
    if (error._tag === "NotOkResponse") {
      return failure(error.errorCode ?? 400, error.details ?? "Bad Request")
    }
    return failure(500, `Internal Server Error: ${error._tag}`)
  }

  const serveFile = (path: string): Response => {
    const file_id = decodeURIComponent(path.split("/")[0] ?? "")
    const upload = state.uploads.get(file_id)
    if (!upload) return failure(404, "Not Found: file not found")
    return new Response(upload.content.slice(), {
      headers: { "content-type": "application/octet-stream" }
    })
  }

  return async (input, init) => {
    const request =
      input instanceof Request && init === undefined
        ? input
        : new Request(input, init && normalizeInit(init))
    const url = new URL(request.url)

    const file = FILE_PATH.exec(url.pathname)
    if (file?.[1] !== undefined) return serveFile(file[1])

    const method = METHOD_PATH.exec(url.pathname)
    if (method?.[1] !== undefined)
      return abortable(callMethod(request, url, method[1]), request.signal)

    return failure(404, "Not Found")
  }
}
