/**
 * @module bot-processor
 * Update processing pipeline: extracts the update type, matches it to
 * the registered handler (function, guard, or guard array), executes
 * the handler, and sends the response back to Telegram.
 */
import type { Update } from "../api/index"
import { describeResponseType, executeAction, withAutoAnswer, type ProcessorEnv } from "./actions"
import type {
  AvailableUpdateTypes,
  ExtractedUpdate,
  BotUpdatesHandlers,
  HandleBatchUpdateFunction,
  HandleResult,
  UpdateHandler,
  GuardedHandler,
  BotContext,
  BotLogger,
  BotBehavior
} from "./types"
import { createBotContext, BotResponse, handlerFor, toBotResponse } from "./types"

export type { ProcessorEnv } from "./actions"

export interface BatchUpdateResult {
  hasErrors: boolean
  updates: Update[]
}

const isGuardedHandler = <U>(handler: UpdateHandler<U>): handler is GuardedHandler<U> =>
  typeof handler === "object" && handler !== null && "handle" in handler

const executeSingleGuard = async <U>(
  guard: GuardedHandler<U>,
  update: U,
  ctx: BotContext
): Promise<BotResponse | null> => {
  const input = { payload: update, ctx }
  if (guard.match) {
    const matched = await guard.match(input)
    if (!matched) return null
  }
  return toBotResponse(await guard.handle(input))
}

const executeGuards = async <U>(
  guards: GuardedHandler<U>[],
  update: U,
  ctx: BotContext
): Promise<BotResponse> => {
  for (const guard of guards) {
    const result = await executeSingleGuard(guard, update, ctx)
    if (result !== null) return result
  }
  return BotResponse.ignore
}

const executeHandler = async <U>(
  handler: UpdateHandler<U>,
  update: U,
  ctx: BotContext
): Promise<BotResponse> => {
  if (typeof handler === "function") {
    return toBotResponse(await handler(update))
  }
  if (Array.isArray(handler)) {
    return await executeGuards(handler, update, ctx)
  }
  if (isGuardedHandler(handler)) {
    const result = await executeSingleGuard(handler, update, ctx)
    return result ?? BotResponse.ignore
  }
  return BotResponse.ignore
}

/**
 * Every field of an `Update` other than `update_id` names its kind — the
 * Bot API guarantees at most one is present. A kind this SDK's types do not
 * know yet (a newer Bot API) still passes, and simply finds no handler.
 */
const isUpdateType = (field: string): field is AvailableUpdateTypes => field !== "update_id"

const pickUpdate = <K extends AvailableUpdateTypes>(
  input: Update,
  type: K
): ExtractedUpdate<K> | undefined => {
  const payload = input[type]
  return payload == null ? undefined : { type, payload }
}

/**
 * Split an `Update` into its kind and its payload:
 * `{ update_id, message }` → `{ type: "message", payload: message }`.
 */
export const extractUpdate = (input: Update): ExtractedUpdate | undefined => {
  for (const field of Object.keys(input)) {
    if (!isUpdateType(field)) continue
    const update = pickUpdate(input, field)
    if (update) return update
  }
  return undefined
}

/**
 * Pair an update with the handler registered for its kind. Generic in the
 * kind, so the handler and the payload it receives stay the same type.
 */
const bindHandler = <K extends AvailableUpdateTypes>(
  handlers: BotUpdatesHandlers,
  update: ExtractedUpdate<K>
): ((ctx: BotContext) => Promise<BotResponse>) | undefined => {
  const handler = handlerFor(handlers, update.type)
  return handler && ((ctx) => executeHandler(handler, update.payload, ctx))
}

export const handleUpdates = async (
  updates: Update[],
  behavior: BotBehavior,
  env: ProcessorEnv
): Promise<BatchUpdateResult> => {
  if (behavior.type === "single") return handleOneByOne(updates, behavior, env)
  return handleEntireBatch(updates, behavior, env.log)
}

const handleEntireBatch = async (
  updates: Update[],
  handlers: HandleBatchUpdateFunction,
  log: BotLogger
): Promise<BatchUpdateResult> => {
  try {
    const doNext = await handlers.on_batch(updates)
    return { hasErrors: !doNext, updates }
  } catch (error) {
    log.warn("handle batch error", {
      errorMessage: error instanceof Error ? error.message : undefined,
      updates: updates.map((_) => Object.keys(_).at(1)),
      error
    })
    return { hasErrors: true, updates }
  }
}

const handleOneByOne = async (
  updates: Update[],
  handlers: BotUpdatesHandlers,
  env: ProcessorEnv
): Promise<BatchUpdateResult> => {
  const results = await Promise.allSettled(
    updates.map((update) => handleOneUpdate(update, handlers, env))
  )
  const hasErrors = results.some(
    (r) => r.status === "rejected" || (r.status === "fulfilled" && r.value !== undefined)
  )
  if (env.settings.log_level === "debug") env.log.debug("handle batch result", results)
  return { hasErrors, updates }
}

/** What the user sees when a handler throws: a reply saying so, to the message if there was one. */
const errorResponse = (updateObject: Update): BotResponse =>
  BotResponse.make({
    type: "message",
    text: `Some internal error has happened (BotHandlerError) while handling this message`,
    message_effect_id: "💩",
    ...(updateObject.message?.message_id
      ? { reply_parameters: { message_id: updateObject.message.message_id } }
      : undefined)
  })

interface HandlerRun {
  response: BotResponse
  error?: string
  duration: number
}

/** Runs the handler; a throw is logged and becomes the error response. */
const runHandler = async (
  handle: (ctx: BotContext) => Promise<BotResponse>,
  update: ExtractedUpdate,
  updateObject: Update,
  log: BotLogger
): Promise<HandlerRun> => {
  const startTime = performance.now()
  const elapsed = () => Math.round(performance.now() - startTime)
  try {
    const response = await handle(createBotContext(update))
    return { response, duration: elapsed() }
  } catch (error) {
    log.warn("error", {
      updateId: updateObject.update_id,
      updateKey: Object.keys(updateObject).at(1),
      name: "BotHandlerError",
      ...(error instanceof Error && { error: error.message })
    })
    const message = error instanceof Error ? error.message : String(error)
    return { response: errorResponse(updateObject), error: message, duration: elapsed() }
  }
}

const statusOf = (run: HandlerRun): HandleResult["status"] => {
  if (run.error !== undefined) return "error"
  return run.response.isEmpty ? "ignored" : "handled"
}

/** Undefined when the update was handled (or ignored); otherwise why it was not. */
const handleOneUpdate = async (
  updateObject: Update,
  handlers: BotUpdatesHandlers,
  env: ProcessorEnv
): Promise<string | undefined> => {
  const update = extractUpdate(updateObject)
  if (!update) {
    env.log.warn("update handle error", { updateId: updateObject.update_id, name: "UnknownUpdate" })
    return "UnknownUpdate"
  }
  const report = { update: updateObject, updateType: update.type }
  const handle = bindHandler(handlers, update)
  if (!handle) {
    env.onHandleResult?.({ ...report, status: "no_handler", duration: 0 })
    return "HandlerNotDefined"
  }

  const run = await runHandler(handle, update, updateObject, env.log)
  if (!run.response) {
    if (env.settings.log_level === "debug") {
      env.log.debug(`Bot response is undefined for update #${updateObject.update_id}`)
    }
    env.onHandleResult?.({ ...report, status: "ignored", duration: run.duration })
    return undefined
  }

  // Each action runs whatever happened to the one before; only `orElse` stops at a failure
  for (const action of withAutoAnswer(update, run.response)) {
    await executeAction(action, update, env)
  }
  const responseType = describeResponseType(run.response)
  env.onHandleResult?.({
    ...report,
    status: statusOf(run),
    ...(responseType ? { responseType } : {}),
    ...(run.error ? { error: run.error } : {}),
    duration: run.duration
  })
  return undefined
}
