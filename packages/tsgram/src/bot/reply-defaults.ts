/**
 * @module reply-defaults
 * Options a bot sets once for everything its handlers send through `ctx`.
 */
import type { ApiParams, BotContext, GuardedHandler, HandlerInput } from "./types"

/**
 * Applied to what `ctx` sends unless the call sets the option itself:
 *
 * - `ctx.reply`: all of them
 * - `ctx.editMessageText`: `parse_mode`, `link_preview_options`
 * - `ctx.replyWithPhoto`, `ctx.replyWithDocument`: `parse_mode` (of the
 *   caption), `disable_notification`, `protect_content`
 * - `ctx.stream`: `parse_mode` (of the final message)
 *
 * `ctx.call` and `BotResponse.make` send exactly what they are given.
 */
export type ReplyDefaults = Pick<
  ApiParams<"send_message">,
  "parse_mode" | "link_preview_options" | "disable_notification" | "protect_content"
>

/** The entries that are set, so an absent default does not become an explicit `undefined`. */
const defined = <T extends object>(options: T): Partial<T> => {
  const result: Partial<T> = {}
  for (const key in options) {
    if (options[key] !== undefined) result[key] = options[key]
  }
  return result
}

/** `ctx` with the defaults under each call's own options. */
const withReplyDefaults = (ctx: BotContext, defaults: ReplyDefaults): BotContext => {
  const { parse_mode, link_preview_options, disable_notification, protect_content } = defaults
  const media = defined({ parse_mode, disable_notification, protect_content })
  return {
    ...ctx,
    reply: (text, options) => ctx.reply(text, { ...defined(defaults), ...options }),
    editMessageText: (text, options) =>
      ctx.editMessageText(text, { ...defined({ parse_mode, link_preview_options }), ...options }),
    replyWithPhoto: (photo, options) => ctx.replyWithPhoto(photo, { ...media, ...options }),
    replyWithDocument: (document, options) =>
      ctx.replyWithDocument(document, { ...media, ...options }),
    stream: (source, options) => ctx.stream(source, { ...defined({ parse_mode }), ...options })
  }
}

/** The guards with `ctx` carrying the defaults, in `match` and in `handle` alike. */
export const guardsWithReplyDefaults = <U>(
  guards: GuardedHandler<U>[],
  defaults: ReplyDefaults | undefined
): GuardedHandler<U>[] => {
  if (defaults === undefined) return guards
  const wrap = ({ payload, ctx }: HandlerInput<U>): HandlerInput<U> => ({
    payload,
    ctx: withReplyDefaults(ctx, defaults)
  })
  return guards.map(({ match, handle }) => ({
    ...(match ? { match: (input: HandlerInput<U>) => match(wrap(input)) } : {}),
    handle: (input) => handle(wrap(input))
  }))
}
