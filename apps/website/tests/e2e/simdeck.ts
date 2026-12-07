/**
 * Safari in the iOS simulator for the e2e scripts: one `simdeck web` call
 * per step. `simdeck` is a CLI on PATH (`simdeck web help` lists what it
 * does); a session is one tab, kept between calls until `stop`.
 *
 * A target is `#<data-testid>`, `text=<words>` or a CSS selector, and only
 * visible elements match.
 */
import { execFile } from "node:child_process"
import { promisify } from "node:util"

const run = promisify(execFile)

/** One `simdeck` call; a failure carries simdeck's own reason. */
const simdeck = async (args: string[], timeoutMs = 180_000): Promise<string> => {
  try {
    const { stdout } = await run("simdeck", args, { timeout: timeoutMs, maxBuffer: 64 << 20 })
    return stdout.trimEnd()
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      throw new Error("simdeck is not on PATH", { cause: error })
    }
    if (error instanceof Error && "killed" in error && error.killed === true) {
      throw new Error(
        `simdeck ${args.slice(0, 2).join(" ")} gave no answer in ${timeoutMs / 1000} s`,
        {
          cause: error
        }
      )
    }
    const stderr =
      error instanceof Error && "stderr" in error && typeof error.stderr === "string"
        ? error.stderr.trim().replace(/^simdeck: /, "")
        : ""
    throw new Error(stderr || (error instanceof Error ? error.message : String(error)), {
      cause: error
    })
  }
}

const web = (...args: Array<string | number>) => simdeck(["web", ...args.map(String)])
const json = async (...args: Array<string | number>): Promise<unknown> =>
  JSON.parse(await web(...args, "--json"))

export const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))

/**
 * Take the tab Safari shows and send it to `url`. `fresh` clears cookies and
 * the origin's storage; `device` names one of several booted simulators (a
 * UDID, a name or a part of it).
 */
export const start = async (url: string, options: { device?: string; fresh?: boolean } = {}) => {
  await web(
    "start",
    url,
    ...(options.fresh ? ["--fresh"] : []),
    ...(options.device === undefined ? [] : ["--device", options.device])
  )
}

/** A URL, or a path on the page's origin. */
export const open = async (target: string) => {
  await web("open", target)
}

/** Scroll the element into view and click it. */
export const tap = async (target: string, nth = 0) => {
  await web("tap", target, "--nth", nth)
}

/** Typed after what the field holds; the value read back. */
export const type = async (target: string, text: string) => String(await json("type", target, text))

export const key = async (name: "Enter" | "Escape" | "Tab") => {
  await web("key", name)
}

/** The text of every visible match. */
export const texts = async (target: string): Promise<string[]> => {
  const values = await json("texts", target)
  return Array.isArray(values) ? values.map(String) : []
}

export const count = async (target: string) => Number(await web("count", target))

export const wait = async (target: string, seconds = 10) => {
  await web("wait", target, "--timeout", seconds)
}

export const gone = async (target: string, seconds = 10) => {
  await web("gone", target, "--timeout", seconds)
}

/** An expression's value in the page; a promise is awaited. */
export const evaluate = (js: string) => json("eval", js)

/** The page as WebKit renders it; resolves to what simdeck says, the file's path. */
export const shot = (path: string) => web("shot", path, "--max", 1600)

export const stop = async () => {
  await web("stop")
}
