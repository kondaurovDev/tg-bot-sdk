/**
 * @module node
 * `@tsgram/emulator/node`: the emulator's HTTP mode on a real port, for
 * libraries that send their requests themselves (Telegraf, a bot in another
 * process) and only let you change the API root.
 */
import { createServer, type IncomingMessage, type ServerResponse } from "node:http"
import type { AddressInfo } from "node:net"

import type { EmulatorFetch } from "./handler"

export interface ServeOptions {
  /** Default `0`: any free port. */
  port?: number
  /** Default `127.0.0.1`. */
  hostname?: string
}

export interface EmulatorServer {
  /** The API root to hand to the bot, e.g. `http://127.0.0.1:53817`. */
  readonly url: string
  close(): Promise<void>
}

/** Reads the whole body: Bot API requests are small, and a buffer needs no stream interop. */
const readBody = async (req: IncomingMessage): Promise<Uint8Array<ArrayBuffer>> => {
  const chunks: Uint8Array[] = []
  for await (const chunk of req) chunks.push(chunk)
  // A copy on a plain `ArrayBuffer`, which is what `BodyInit` accepts
  return new Uint8Array(Buffer.concat(chunks))
}

const toRequest = async (req: IncomingMessage, origin: string): Promise<Request> => {
  const headers = new Headers()
  for (const [name, value] of Object.entries(req.headers)) {
    if (Array.isArray(value)) for (const item of value) headers.append(name, item)
    else if (value !== undefined) headers.set(name, value)
  }
  const hasBody = req.method !== "GET" && req.method !== "HEAD"
  return new Request(new URL(req.url ?? "/", origin), {
    method: req.method ?? "GET",
    headers,
    ...(hasBody ? { body: await readBody(req) } : {})
  })
}

const send = async (response: Response, res: ServerResponse): Promise<void> => {
  res.statusCode = response.status
  response.headers.forEach((value, name) => res.setHeader(name, value))
  res.end(Buffer.from(await response.arrayBuffer()))
}

/**
 * Serves an emulator (or its `fetch`) over HTTP:
 *
 * ```ts
 * const server = await serve(emulator)
 * const bot = new Telegraf("123:abc", { telegram: { apiRoot: server.url } })
 * ```
 */
export const serve = (
  target: EmulatorFetch | { readonly fetch: EmulatorFetch },
  options: ServeOptions = {}
): Promise<EmulatorServer> => {
  const handle = typeof target === "function" ? target : target.fetch
  const hostname = options.hostname ?? "127.0.0.1"
  let origin = ""

  const server = createServer((req, res) => {
    toRequest(req, origin)
      .then(handle)
      .then((response) => send(response, res))
      .catch((cause: unknown) => {
        res.statusCode = 500
        res.setHeader("content-type", "application/json")
        res.end(JSON.stringify({ ok: false, error_code: 500, description: String(cause) }))
      })
  })

  return new Promise((resolve, reject) => {
    server.once("error", reject)
    server.listen(options.port ?? 0, hostname, () => {
      server.off("error", reject)
      const address = server.address()
      const port =
        typeof address === "object" && address !== null ? (address satisfies AddressInfo).port : 0
      origin = `http://${hostname.includes(":") ? `[${hostname}]` : hostname}:${port}`
      resolve({
        url: origin,
        close: () =>
          new Promise<void>((done, fail) => {
            server.closeAllConnections()
            server.close((error) => (error ? fail(error) : done()))
          })
      })
    })
  })
}
