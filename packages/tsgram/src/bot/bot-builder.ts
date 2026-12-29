/**
 * @module bot-builder
 * Fluent builder API for configuring a bot. Provides typed helper
 * factories (command, text, photo, etc.) and terminates with
 * {@link Bot.run} (polling) or {@link Bot.webhook} (webhook).
 */
import type {
  Message,
  CallbackQuery,
  InlineQuery,
  SharedWidgetQuery,
  Update,
  WidgetQuery
} from "../api/index"

import type {
  GuardedHandler,
  HandlerInput,
  HandlerOutput,
  AvailableUpdateTypes,
  UpdatePayload,
  BotLogger,
  HandleResult,
  ClientSource
} from "./types"
import { toUpdatesHandlers } from "./types"

import type { PollSettings } from "./polling"
import { guardsWithReplyDefaults, type ReplyDefaults } from "./reply-defaults"
import type { BotInstance, WebhookHandler } from "./run"
import { runBot, createWebhook } from "./run"

// ---------------------------------------------------------------------------
// Handler function shorthand
// ---------------------------------------------------------------------------

export type HandlerFn<U> = (input: HandlerInput<U>) => HandlerOutput

// ---------------------------------------------------------------------------
// Helper interfaces — injected into onXxx callbacks
// ---------------------------------------------------------------------------

/** A message known to carry the field: inside the handler it is not optional. */
export type MessageWith<K extends keyof Message> = Message & {
  [P in K]-?: NonNullable<Message[P]>
}

/** A handler's input with what followed the prefix its guard matched on. */
export type PrefixHandlerFn<U> = (
  input: HandlerInput<U> & { readonly rest: string }
) => HandlerOutput

export interface MessageHelpers {
  command: (cmd: string, handler: HandlerFn<Message>) => GuardedHandler<Message>
  /**
   * A message that carries the field, any field of `Message`:
   * `has("successful_payment", ({ payload }) => payload.successful_payment.total_amount)`.
   */
  has: <K extends keyof Message>(
    field: K,
    handler: HandlerFn<MessageWith<K>>
  ) => GuardedHandler<Message>
  text: (handler: HandlerFn<MessageWith<"text">>) => GuardedHandler<Message>
  photo: (handler: HandlerFn<MessageWith<"photo">>) => GuardedHandler<Message>
  document: (handler: HandlerFn<MessageWith<"document">>) => GuardedHandler<Message>
  sticker: (handler: HandlerFn<MessageWith<"sticker">>) => GuardedHandler<Message>
  fallback: (handler: HandlerFn<Message>) => GuardedHandler<Message>
}

export interface CallbackQueryHelpers {
  data: (
    pattern: string | RegExp,
    handler: HandlerFn<CallbackQuery>
  ) => GuardedHandler<CallbackQuery>
  /**
   * `data` that starts with the prefix; the handler gets what follows it:
   * `prefix("buy:", ({ rest }) => …)` takes `"42"` out of `"buy:42"`.
   */
  prefix: (prefix: string, handler: PrefixHandlerFn<CallbackQuery>) => GuardedHandler<CallbackQuery>
  fallback: (handler: HandlerFn<CallbackQuery>) => GuardedHandler<CallbackQuery>
}

export interface InlineQueryHelpers {
  query: (pattern: string | RegExp, handler: HandlerFn<InlineQuery>) => GuardedHandler<InlineQuery>
  fallback: (handler: HandlerFn<InlineQuery>) => GuardedHandler<InlineQuery>
}

/** Helpers for `onWidgetQuery` / `onSharedWidgetQuery`: match on the request's `data`. */
export interface WidgetQueryHelpers<U extends WidgetQuery | SharedWidgetQuery> {
  data: (pattern: string | RegExp, handler: HandlerFn<U>) => GuardedHandler<U>
  /** `data` that starts with the prefix; the handler gets what follows it as `rest`. */
  prefix: (prefix: string, handler: PrefixHandlerFn<U>) => GuardedHandler<U>
  fallback: (handler: HandlerFn<U>) => GuardedHandler<U>
}

export interface GenericHelpers<U> {
  fallback: (handler: HandlerFn<U>) => GuardedHandler<U>
}

// ---------------------------------------------------------------------------
// Registration input: callback with helpers, a guard, or a list of guards
// ---------------------------------------------------------------------------

export type HandlerRegistration<U, H> =
  | ((helpers: H) => GuardedHandler<U>[])
  | GuardedHandler<U>
  | GuardedHandler<U>[]

// ---------------------------------------------------------------------------
// Bot config for run / webhook
// ---------------------------------------------------------------------------

export type BotRunConfig = ClientSource & {
  poll?: Partial<PollSettings>
  onUpdate?: (update: Update) => void
  onHandleResult?: (result: HandleResult) => void
  logger?: BotLogger
}

export type BotWebhookConfig = ClientSource & {
  /** Secret token verified against `X-Telegram-Bot-Api-Secret-Token`; see `WebhookBotConfig`. */
  secret_token?: string
  onHandleResult?: (result: HandleResult) => void
  logger?: BotLogger
}

// ---------------------------------------------------------------------------
// Bot interface
// ---------------------------------------------------------------------------

export interface Bot {
  /**
   * Shortcut for the most common case — one command, one handler:
   * `bot.command("/start", ({ ctx }) => ctx.reply("Hi"))`.
   * Equivalent to `onMessage(({ command }) => [command(cmd, handler)])`.
   */
  command(cmd: string, handler: HandlerFn<Message>): Bot
  /** Shortcut: handle any text message (`onMessage(({ text }) => [text(handler)])`). */
  onText(handler: HandlerFn<Message>): Bot
  /**
   * Shortcut: handle a callback query whose `data` equals the string or
   * matches the RegExp (`onCallbackQuery(({ data }) => [data(pattern, handler)])`).
   */
  onCallback(pattern: string | RegExp, handler: HandlerFn<CallbackQuery>): Bot

  onMessage(input: HandlerRegistration<Message, MessageHelpers>): Bot
  onEditedMessage(input: HandlerRegistration<Message, GenericHelpers<Message>>): Bot
  onChannelPost(input: HandlerRegistration<Message, GenericHelpers<Message>>): Bot
  onEditedChannelPost(input: HandlerRegistration<Message, GenericHelpers<Message>>): Bot
  onBusinessMessage(input: HandlerRegistration<Message, GenericHelpers<Message>>): Bot
  onEditedBusinessMessage(input: HandlerRegistration<Message, GenericHelpers<Message>>): Bot
  onCallbackQuery(input: HandlerRegistration<CallbackQuery, CallbackQueryHelpers>): Bot
  onInlineQuery(input: HandlerRegistration<InlineQuery, InlineQueryHelpers>): Bot
  /**
   * Requests from widgets in messages sent by the bot (Bot API 10.4). A
   * handler that responds without `ctx.answerWidgetQuery` gets an empty
   * answer sent for it.
   */
  onWidgetQuery(input: HandlerRegistration<WidgetQuery, WidgetQueryHelpers<WidgetQuery>>): Bot
  /** Requests from forwarded copies of the bot's shared widgets. */
  onSharedWidgetQuery(
    input: HandlerRegistration<SharedWidgetQuery, WidgetQueryHelpers<SharedWidgetQuery>>
  ): Bot

  on<K extends AvailableUpdateTypes>(
    type: K,
    input: HandlerRegistration<UpdatePayload<K>, GenericHelpers<UpdatePayload<K>>>
  ): Bot

  /** Apply a plugin — a function that registers handlers and returns the bot (e.g. `defineScreens(...)`). */
  use(plugin: (bot: Bot) => Bot): Bot

  run(config: BotRunConfig): Promise<BotInstance>
  webhook(config: BotWebhookConfig): WebhookHandler
}

// ---------------------------------------------------------------------------
// Helper factories
// ---------------------------------------------------------------------------

const carries = <K extends keyof Message>(message: Message, field: K): message is MessageWith<K> =>
  message[field] !== undefined && message[field] !== null

/**
 * A guard on a field of the message whose handler sees the field as present.
 * `present` is the test; the narrowing itself is `carries`.
 */
const fieldGuard = <K extends keyof Message>(
  field: K,
  handler: HandlerFn<MessageWith<K>>,
  present: (message: Message) => boolean = (message) => carries(message, field)
): GuardedHandler<Message> => ({
  match: ({ payload }) => present(payload),
  handle: ({ payload, ctx }) => (carries(payload, field) ? handler({ payload, ctx }) : ctx.ignore)
})

/** A guard on `data` starting with the prefix, handing the rest to the handler. */
const prefixGuard = <U extends { data?: string }>(
  prefix: string,
  handler: PrefixHandlerFn<U>
): GuardedHandler<U> => ({
  match: ({ payload }) => payload.data?.startsWith(prefix) === true,
  handle: (input) => handler({ ...input, rest: (input.payload.data ?? "").slice(prefix.length) })
})

function makeMessageHelpers(): MessageHelpers {
  return {
    has: (field, handler) => fieldGuard(field, handler),
    command: (cmd, handler) => {
      // Accept "start" and "/START" alike; ctx.command is always "/lowercase".
      const expected = (cmd.startsWith("/") ? cmd : `/${cmd}`).toLowerCase()
      return {
        match: ({ ctx }) => ctx.command === expected,
        handle: handler
      }
    },
    // An empty text is no text, as before
    text: (handler) => fieldGuard("text", handler, ({ text }) => !!text),
    photo: (handler) => fieldGuard("photo", handler),
    document: (handler) => fieldGuard("document", handler),
    sticker: (handler) => fieldGuard("sticker", handler),
    fallback: (handler) => ({ handle: handler })
  }
}

function makeCallbackQueryHelpers(): CallbackQueryHelpers {
  return {
    data: (pattern, handler) => ({
      match: ({ payload }) =>
        typeof pattern === "string" ? payload.data === pattern : pattern.test(payload.data ?? ""),
      handle: handler
    }),
    prefix: prefixGuard,
    fallback: (handler) => ({ handle: handler })
  }
}

function makeInlineQueryHelpers(): InlineQueryHelpers {
  return {
    query: (pattern, handler) => ({
      match: ({ payload }) =>
        typeof pattern === "string" ? payload.query === pattern : pattern.test(payload.query),
      handle: handler
    }),
    fallback: (handler) => ({ handle: handler })
  }
}

function makeWidgetQueryHelpers<
  U extends WidgetQuery | SharedWidgetQuery
>(): WidgetQueryHelpers<U> {
  return {
    data: (pattern, handler) => ({
      match: ({ payload }) =>
        typeof pattern === "string" ? payload.data === pattern : pattern.test(payload.data),
      handle: handler
    }),
    prefix: prefixGuard,
    fallback: (handler) => ({ handle: handler })
  }
}

function makeGenericHelpers<U>(): GenericHelpers<U> {
  return {
    fallback: (handler) => ({ handle: handler })
  }
}

// ---------------------------------------------------------------------------
// resolve registration input (callback or direct array) into GuardedHandler[]
// ---------------------------------------------------------------------------

function resolve<U, H>(
  makeHelpers: () => H,
  input: HandlerRegistration<U, H>
): GuardedHandler<U>[] {
  if (typeof input === "function") {
    return input(makeHelpers())
  }
  return Array.isArray(input) ? input : [input]
}

// ---------------------------------------------------------------------------
// createBot
// ---------------------------------------------------------------------------

/** Guards registered so far, by update kind. */
type GuardTable<K extends AvailableUpdateTypes = AvailableUpdateTypes> = {
  [P in K]?: GuardedHandler<UpdatePayload<P>>[]
}

// Generic in the kind — a view of the table narrowed to `K` — so the guards
// written under a kind are checked against that kind's payload.
function appendGuards<K extends AvailableUpdateTypes>(
  table: GuardTable<K>,
  type: K,
  guards: GuardedHandler<UpdatePayload<K>>[]
): void {
  table[type] = [...(table[type] ?? []), ...guards]
}

export interface BotOptions {
  /** Options for everything the handlers send through `ctx`; a call's own options win. */
  replyDefaults?: ReplyDefaults
}

export function createBot(options?: BotOptions): Bot {
  const table: GuardTable = {}

  /** Registers the guards under their kind and hands the bot back, for chaining. */
  function add<K extends AvailableUpdateTypes>(
    type: K,
    guards: GuardedHandler<UpdatePayload<K>>[]
  ): Bot {
    appendGuards(table, type, guardsWithReplyDefaults(guards, options?.replyDefaults))
    return bot
  }

  const bot: Bot = {
    command(cmd, handler) {
      return bot.onMessage(({ command }) => [command(cmd, handler)])
    },

    onText(handler) {
      return bot.onMessage(({ text }) => [text(handler)])
    },

    onCallback(pattern, handler) {
      return bot.onCallbackQuery(({ data }) => [data(pattern, handler)])
    },

    onMessage: (input) => add("message", resolve(makeMessageHelpers, input)),

    onEditedMessage: (input) => add("edited_message", resolve(makeGenericHelpers<Message>, input)),

    onChannelPost: (input) => add("channel_post", resolve(makeGenericHelpers<Message>, input)),

    onEditedChannelPost: (input) =>
      add("edited_channel_post", resolve(makeGenericHelpers<Message>, input)),

    onBusinessMessage: (input) =>
      add("business_message", resolve(makeGenericHelpers<Message>, input)),

    onEditedBusinessMessage: (input) =>
      add("edited_business_message", resolve(makeGenericHelpers<Message>, input)),

    onCallbackQuery: (input) => add("callback_query", resolve(makeCallbackQueryHelpers, input)),

    onInlineQuery: (input) => add("inline_query", resolve(makeInlineQueryHelpers, input)),

    onWidgetQuery: (input) =>
      add("widget_query", resolve(makeWidgetQueryHelpers<WidgetQuery>, input)),

    onSharedWidgetQuery: (input) =>
      add("shared_widget_query", resolve(makeWidgetQueryHelpers<SharedWidgetQuery>, input)),

    on<K extends AvailableUpdateTypes>(
      type: K,
      input: HandlerRegistration<UpdatePayload<K>, GenericHelpers<UpdatePayload<K>>>
    ) {
      return add(type, resolve(makeGenericHelpers<UpdatePayload<K>>, input))
    },

    use(plugin) {
      return plugin(bot)
    },

    async run(config) {
      if (Object.keys(table).length === 0) {
        console.warn("No handlers are defined for bot")
      }
      return runBot({
        ...config,
        mode: "single",
        ...toUpdatesHandlers(table)
      })
    },

    webhook(config) {
      return createWebhook({
        ...config,
        ...toUpdatesHandlers(table)
      })
    }
  }

  return bot
}
