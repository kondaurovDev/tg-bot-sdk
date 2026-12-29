import type { WebApp, WebAppChat, WebAppInitData, WebAppUser } from "./specification/webapp"

/**
 * The Mini App object of the page, or `undefined` where there is none: the
 * script is not loaded, or the code runs on a server.
 *
 * The script defines the object in any browser. Outside Telegram, and in a
 * Mini App opened from a keyboard button or from inline mode, its `initData`
 * is an empty string.
 */
export const getWebApp = (): WebApp | undefined =>
  typeof window === "undefined" ? undefined : window.Telegram?.WebApp

/** Why {@link verifyInitData} refused the data. */
export type InitDataRefusal =
  /** No `hash` field: not launch data at all, or an empty string */
  | "missing-hash"
  /** The hash is not the one the bot token gives: forged, or another bot's */
  | "bad-signature"
  /** Signed by Telegram longer ago than `maxAge` */
  | "expired"
  /** Signed by Telegram, but a field is not what the docs describe */
  | "malformed"

export type VerifyInitDataResult =
  | { readonly ok: true; readonly data: WebAppInitData }
  | { readonly ok: false; readonly reason: InitDataRefusal }

export interface VerifyInitDataInput {
  /** `Telegram.WebApp.initData` as the page sent it: a query string */
  initData: string
  /** The token of the bot the Mini App belongs to */
  botToken: string
  /**
   * How old the data may be, in seconds. Default: 86400 (a day). The data is a
   * bearer credential until then, so keep it as short as the app allows.
   */
  maxAge?: number
  /** The current time; the clock by default */
  now?: Date
}

const DEFAULT_MAX_AGE = 86_400

const encoder = new TextEncoder()

const hmacKey = (key: BufferSource, usage: "sign" | "verify") =>
  crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, [usage])

/** `HMAC-SHA-256("WebAppData", bot_token)`: the key Telegram signs launch data with. */
const secretKeyOf = async (botToken: string): Promise<ArrayBuffer> =>
  crypto.subtle.sign(
    "HMAC",
    await hmacKey(encoder.encode("WebAppData"), "sign"),
    encoder.encode(botToken)
  )

/** Telegram sorts the fields as plain strings, not by a locale. */
const byCodeUnit = ([a]: [string, string], [b]: [string, string]): number => {
  if (a < b) return -1
  return a > b ? 1 : 0
}

const checkStringOf = (fields: [string, string][]): string =>
  fields
    .toSorted(byCodeUnit)
    .map(([key, value]) => `${key}=${value}`)
    .join("\n")

const toHex = (buffer: ArrayBuffer): string =>
  Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, "0")).join("")

const fromHex = (hex: string): Uint8Array<ArrayBuffer> | undefined => {
  if (hex.length % 2 !== 0 || !/^[0-9a-f]*$/i.test(hex)) return undefined
  const bytes = new Uint8Array(hex.length / 2)
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  }
  return bytes
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null

const isUser = (value: unknown): value is WebAppUser =>
  isRecord(value) && typeof value["id"] === "number" && typeof value["first_name"] === "string"

const isChat = (value: unknown): value is WebAppChat =>
  isRecord(value) &&
  typeof value["id"] === "number" &&
  typeof value["title"] === "string" &&
  (value["type"] === "group" || value["type"] === "supergroup" || value["type"] === "channel")

const CHAT_TYPES = ["sender", "private", "group", "supergroup", "channel"] as const

const isChatType = (value: string): value is (typeof CHAT_TYPES)[number] =>
  CHAT_TYPES.some((type) => type === value)

class Malformed extends Error {}

/** A field that carries JSON, checked to be the object the docs describe. */
const jsonField = <T>(
  params: URLSearchParams,
  name: string,
  is: (value: unknown) => value is T
): T | undefined => {
  const raw = params.get(name)
  if (raw === null) return undefined
  const value: unknown = JSON.parse(raw)
  if (!is(value)) throw new Malformed(name)
  return value
}

const numberField = (params: URLSearchParams, name: string): number | undefined => {
  const raw = params.get(name)
  if (raw === null) return undefined
  const value = Number(raw)
  if (raw === "" || !Number.isFinite(value)) throw new Malformed(name)
  return value
}

/** The verified fields as the object `initDataUnsafe` holds on the page. */
const parseFields = (params: URLSearchParams, hash: string): WebAppInitData => {
  const text = (name: string) => params.get(name) ?? undefined
  const auth_date = numberField(params, "auth_date")
  if (auth_date === undefined) throw new Malformed("auth_date")
  const chat_type = text("chat_type")
  if (chat_type !== undefined && !isChatType(chat_type)) throw new Malformed("chat_type")
  const optional = {
    query_id: text("query_id"),
    chat_join_request_query_id: text("chat_join_request_query_id"),
    user: jsonField(params, "user", isUser),
    receiver: jsonField(params, "receiver", isUser),
    chat: jsonField(params, "chat", isChat),
    chat_type,
    chat_instance: text("chat_instance"),
    start_param: text("start_param"),
    can_send_after: numberField(params, "can_send_after")
  }
  return {
    auth_date,
    hash,
    signature: text("signature") ?? "",
    // Absent fields stay absent, as on the page
    ...Object.fromEntries(Object.entries(optional).filter(([, value]) => value !== undefined))
  }
}

/**
 * Verify the launch data a Mini App sent to your server and return it parsed.
 *
 * `Telegram.WebApp.initDataUnsafe` on the page is whatever the page says it
 * is. The server learns who opened the app only from `initData`, the signed
 * string, checked with the bot token as the
 * {@link https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app | docs}
 * describe:
 * 1. `data_check_string` is every field except `hash`, sorted, as `key=value` lines
 * 2. `secret_key = HMAC-SHA-256("WebAppData", bot_token)`
 * 3. `hash` must equal `HMAC-SHA-256(secret_key, data_check_string)`
 *
 * A valid signature is then held to `maxAge`, so a leaked string stops working.
 *
 * Uses the Web Crypto API: Node.js, Deno, Bun and edge runtimes.
 *
 * @example
 * ```ts
 * const launch = await verifyInitData({
 *   initData: request.headers.get("x-telegram-init-data") ?? "",
 *   botToken: env.BOT_TOKEN
 * })
 * if (!launch.ok) return new Response(launch.reason, { status: 401 })
 * const userId = launch.data.user?.id
 * ```
 */
export const verifyInitData = async (input: VerifyInitDataInput): Promise<VerifyInitDataResult> => {
  const params = new URLSearchParams(input.initData)
  const hash = params.get("hash")
  if (hash === null) return { ok: false, reason: "missing-hash" }
  params.delete("hash")

  const signature = fromHex(hash)
  if (signature === undefined) return { ok: false, reason: "bad-signature" }
  // `verify` compares in constant time
  const authentic = await crypto.subtle.verify(
    "HMAC",
    await hmacKey(await secretKeyOf(input.botToken), "verify"),
    signature,
    encoder.encode(checkStringOf([...params.entries()]))
  )
  if (!authentic) return { ok: false, reason: "bad-signature" }

  let data: WebAppInitData
  try {
    data = parseFields(params, hash)
  } catch {
    // A field that is not JSON, or not the documented object
    return { ok: false, reason: "malformed" }
  }
  const age = (input.now ?? new Date()).getTime() / 1000 - data.auth_date
  if (age > (input.maxAge ?? DEFAULT_MAX_AGE)) return { ok: false, reason: "expired" }
  return { ok: true, data }
}

export interface SignInitDataInput {
  /** The token of the bot the data is signed for */
  botToken: string
  /** The launch data; `auth_date` is now when left out */
  data: Partial<Omit<WebAppInitData, "hash" | "signature">>
}

/**
 * Launch data signed with the bot token, as Telegram would send it: for tests
 * of a server that calls {@link verifyInitData}, and for opening a Mini App
 * outside Telegram during development.
 *
 * Whoever holds the bot token can sign any user. It never belongs in a page.
 */
export const signInitData = async (input: SignInitDataInput): Promise<string> => {
  const fields = Object.entries({
    auth_date: Math.floor(Date.now() / 1000),
    ...input.data
  }).flatMap(([key, value]): [string, string][] => {
    if (value === undefined) return []
    return [[key, typeof value === "object" ? JSON.stringify(value) : String(value)]]
  })
  const hash = await crypto.subtle.sign(
    "HMAC",
    await hmacKey(await secretKeyOf(input.botToken), "sign"),
    encoder.encode(checkStringOf(fields))
  )
  return new URLSearchParams([...fields, ["hash", toHex(hash)]]).toString()
}
