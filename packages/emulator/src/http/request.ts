/**
 * @module http-request
 * What libraries hand to `fetch`, made acceptable to `new Request`, and the
 * caller's abort honoured the way `fetch` honours it.
 */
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
export const normalizeInit = (init: RequestInit) => ({
  ...init,
  signal: toNativeSignal(init.signal),
  ...(init.body ? { duplex: "half" } : {})
})

/**
 * Rejects when the caller aborts, as `fetch` does: a library stopping its
 * polling loop aborts the pending long poll and waits for it to settle.
 */
export const abortable = (work: Promise<Response>, signal: AbortSignal): Promise<Response> => {
  if (signal.aborted) return Promise.reject(signal.reason)
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(signal.reason)
    signal.addEventListener("abort", onAbort, { once: true })
    work.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort))
  })
}
