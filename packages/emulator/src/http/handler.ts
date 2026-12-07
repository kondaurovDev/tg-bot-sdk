/**
 * @module http
 * The emulator over HTTP: a `fetch`-shaped handler that answers the way
 * `api.telegram.org` does, so a bot built with any library — grammY,
 * Telegraf, a hand-written client — runs against the emulator by pointing
 * its API root here (`serve` in `node.ts`) or by using it as its `fetch`.
 *
 * - `POST|GET /bot<token>/<method>`: the method in any case, with or without
 *   underscores; `/bot<token>/test/<method>` works the same. The token is
 *   not checked. Parameters: `params.ts`.
 * - The answer is `{ ok: true, result }` or `{ ok: false, error_code,
 *   description }`, with the error code as the HTTP status.
 * - `GET /file/bot<token>/<file_path>` serves the bytes behind `get_file`.
 */
import type { Api } from "tsgram/api"
import type { MethodInput, TgBotClient } from "tsgram/client"

import type { EmulatorState } from "../state/state"
import { readParams, type Params } from "./params"
import { abortable, normalizeInit } from "./request"

/** The shape of the global `fetch`, so the handler can stand in for it. */
export type EmulatorFetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>

const METHOD_PATH = /^\/bot[^/]+\/(?:test\/)?([A-Za-z_]+)\/?$/
const FILE_PATH = /^\/file\/bot[^/]+\/(?:test\/)?(.+)$/

/** `sendMessage`, `send_message`, `SENDMESSAGE` → one key. */
const normalize = (name: string): string => name.replaceAll("_", "").toLowerCase()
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
