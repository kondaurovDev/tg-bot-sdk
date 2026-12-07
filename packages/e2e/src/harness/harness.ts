/**
 * @module harness
 * A Bot API client that validates what it gets back: every successful call is
 * checked against the spec and counted, so a scenario is just the calls.
 */
import { appendFileSync } from "node:fs"

import type { Api } from "tsgram/api"
import {
  TgBotClientError,
  type ClientErrorReason,
  type MethodInput,
  type TgBotClient
} from "tsgram/client"

import { knownDrift } from "../spec/known-drift"
import type { BotApiSpec } from "../spec/spec"
import { formatIssue, makeValidator, methodNameOf, type Issue } from "../spec/validate"
import { summaryOf, type FoundIssue, type RunRecord } from "./summary"

export type { FoundIssue } from "./summary"

/** Default pause between calls: a scenario is a burst no real bot sends. */
const PACE_MS = 300
/** The longest wait Telegram may ask for (429 `retry after N`) that is honoured. */
const MAX_RETRY_AFTER_S = 60
const MAX_RETRIES = 3

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export interface Harness {
  readonly client: TgBotClient
  /** Call a method; throws on an API error, records the issues of its result. */
  readonly call: <M extends keyof Api>(
    method: M,
    input: MethodInput<M>
  ) => Promise<ReturnType<Api[M]>>
  /** Unexpected issues recorded since the last take, as report lines. */
  readonly takeIssues: () => string[]
  /** The run so far, as Markdown. */
  readonly summary: () => string
  /** Print the summary, and add it to the job summary when run by GitHub Actions. */
  readonly writeSummary: () => void
}

export interface HarnessOptions {
  /** Pause before every call, in milliseconds. Default: `300`. */
  paceMs?: number
}

const isKnown = (issue: Issue): boolean =>
  knownDrift.some((drift) => drift.kind === issue.kind && drift.where === issue.where)

/** The wait a 429 asks for, in seconds; NaN for any other failure. */
const retryAfterOf = (error: ClientErrorReason): number =>
  error._tag === "NotOkResponse" && error.errorCode === 429
    ? Number(/retry after (\d+)/.exec(error.details ?? "")?.[1])
    : NaN

interface Recorder extends RunRecord {
  pending: FoundIssue[]
}

/** Counts the call and files each issue of its result as known drift or unexpected. */
const record = (run: Recorder, name: string, issues: readonly Issue[]): void => {
  run.called.set(name, (run.called.get(name) ?? 0) + 1)
  for (const issue of issues) {
    const found = { ...issue, method: name }
    if (isKnown(issue)) run.known.push(found)
    else {
      run.unexpected.push(found)
      run.pending.push(found)
    }
  }
}

export const makeHarness = (
  spec: BotApiSpec,
  client: TgBotClient,
  options: HarnessOptions = {}
): Harness => {
  const paceMs = options.paceMs ?? PACE_MS
  const validator = makeValidator(spec)
  const run: Recorder = { called: new Map(), unexpected: [], known: [], pending: [] }

  const call: Harness["call"] = async (method, input) => {
    const name = methodNameOf(method)
    for (let attempt = 0; ; attempt++) {
      if (paceMs > 0) await sleep(paceMs)
      const result = await client.executeSafe(method, input)
      if (result.ok) {
        record(run, name, validator.checkResult(name, result.data))
        return result.data
      }
      const retryAfter = retryAfterOf(result.error)
      if (attempt < MAX_RETRIES && retryAfter <= MAX_RETRY_AFTER_S) {
        await sleep((retryAfter + 1) * 1000)
        continue
      }
      // The message only: a cause may carry the request URL, which has the token
      throw new Error(`${name}: ${new TgBotClientError(result.error).message}`)
    }
  }

  const takeIssues = (): string[] => {
    const lines = run.pending.map((issue) => `${issue.method} ${formatIssue(issue)}`)
    run.pending = []
    return lines
  }

  const summary = () => summaryOf(spec, run)

  const writeSummary = (): void => {
    const text = summary()
    console.log(text)
    const file = process.env["GITHUB_STEP_SUMMARY"]
    if (file) appendFileSync(file, text)
  }

  return { client, call, takeIssues, summary, writeSummary }
}
