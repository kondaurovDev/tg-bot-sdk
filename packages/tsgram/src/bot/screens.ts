/**
 * @module screens
 * Declarative inline-keyboard navigation: describe screens as data
 * (text + buttons + parent), get a plugin that renders them, wires
 * `/start`, handles button taps (edit in place), Back and custom actions.
 *
 * ```ts
 * const screens = defineScreens({
 *   root:  { text: "Main menu", buttons: [[{ label: "Hours", next: "hours" }]] },
 *   hours: { text: "Mon–Fri 9–18", parent: "root" }
 * })
 * createBot().use(screens).webhook({ ... })
 * ```
 */
import type { CallbackQuery, InlineKeyboardButton, Message } from "../api/index"

import type { Bot } from "./bot-builder"
import type {
  BotResponse,
  GuardedHandler,
  HandlerInput,
  HandlerOutput,
  HandlerResult
} from "./types"
import { isReadonlyArray, resolveChatId } from "./types"

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export type ParseMode = "HTML" | "MarkdownV2"

/** Handler input a screen sees: the `/start` message or the tapped callback query. */
export type ScreenInput = HandlerInput<Message | CallbackQuery>

/** A static value or a function of the current update. */
export type Resolvable<T> = T | ((input: ScreenInput) => T | PromiseLike<T>)

/** Navigate to another screen (edits the message in place). */
export interface ScreenButtonNext<K extends string> {
  readonly label: string
  readonly next: K
}

/** Open an external link. */
export interface ScreenButtonUrl {
  readonly label: string
  readonly url: string
}

/** Run a handler; whatever it returns is sent. The screen stays as is. */
export interface ScreenButtonAction {
  readonly label: string
  readonly action: (input: HandlerInput<CallbackQuery>) => HandlerOutput
}

export type ScreenButton<K extends string> =
  | ScreenButtonNext<K>
  | ScreenButtonUrl
  | ScreenButtonAction

/** Buttons as rows, or a flat list (one button per row). */
export type ScreenButtons<K extends string> =
  | readonly ScreenButton<K>[]
  | readonly (readonly ScreenButton<K>[])[]

export interface Screen<K extends string> {
  readonly text: Resolvable<string>
  readonly buttons?: Resolvable<ScreenButtons<K>>
  /** Adds a Back button leading here (unless `back` is disabled). */
  readonly parent?: K
  readonly parse_mode?: ParseMode
}

/**
 * Optional per-chat storage of the navigation stack. With a store, Back undoes
 * the last step (correct when a screen is reachable from several places);
 * without it, Back goes to the screen's static `parent`.
 */
export interface ScreenStore {
  get(chatId: number): Promise<readonly string[] | null | undefined>
  set(chatId: number, stack: readonly string[]): Promise<void>
}

export interface ScreensOptions<K extends string> {
  /** Screen shown on `/start`. Defaults to the first key. */
  readonly start?: K
  /** Command that opens `start`; `false` to register none. Default `"/start"`. */
  readonly command?: string | false
  /** Back button label, or `false` to never render Back. Default `"‹ Back"`. */
  readonly back?: string | false
  /** Rows appended to every screen (e.g. a "Talk to a human" link). */
  readonly footer?: ScreenButtons<K>
  /** Per-chat navigation stack — enables undo-style Back. */
  readonly store?: ScreenStore
  /** Called whenever a screen is shown; handy for analytics. */
  readonly onEnter?: (screen: K, input: ScreenInput) => void | PromiseLike<void>
  /** Prefix of generated `callback_data`. Default `"s:"`. Keep it short. */
  readonly prefix?: string
  /** Default parse mode for screen texts. */
  readonly parse_mode?: ParseMode
  /** Max depth of the stored navigation stack. Default 20. */
  readonly max_stack?: number
}

export interface RenderedScreen {
  readonly text: string
  readonly reply_markup: { readonly inline_keyboard: InlineKeyboardButton[][] }
  readonly parse_mode?: ParseMode
}

export interface Screens<K extends string> {
  /** Install into a bot: `createBot().use(screens)`. */
  (bot: Bot): Bot
  readonly ids: readonly K[]
  readonly start: K
  /** Render a screen into text + inline keyboard (Back resolved from `parent`). */
  render(id: K, input: ScreenInput): Promise<RenderedScreen>
  /**
   * Handler that opens a screen as a new message — for custom entry points:
   * `command("/menu", screens.open("root"))`.
   */
  open(id: K): (input: HandlerInput<Message>) => Promise<BotResponse>
  /** Message handlers (the start command). Use when composing by hand. */
  readonly messageHandlers: GuardedHandler<Message>[]
  /** Callback query handlers (navigation, back, actions). */
  readonly callbackHandlers: GuardedHandler<CallbackQuery>[]
}

// ---------------------------------------------------------------------------
// Implementation
// ---------------------------------------------------------------------------

// What a screen resolves is never itself a function (a text, or buttons), so
// a function here can only be the resolver.
const resolve = async <T extends string | readonly unknown[] | undefined>(
  value: Resolvable<T>,
  input: ScreenInput
): Promise<T> => (typeof value === "function" ? value(input) : value)

/** A flat list is one button per row; a list of lists is the rows as given. */
const toRows = <K extends string>(buttons: ScreenButtons<K> | undefined): ScreenButton<K>[][] =>
  (buttons ?? []).map((item) => (isReadonlyArray(item) ? [...item] : [item]))

const chatIdOf = (input: ScreenInput): number | undefined => resolveChatId(input.payload)

// callback_data layout (kept short — Telegram allows 64 bytes):
//   <prefix>g:<from>:<to>      go to screen `to` (from `from`)
//   <prefix>b:<current>        back from `current`
//   <prefix>a:<screen>:<index> run action button #index of `screen`
const GO = "g:"
const BACK = "b:"
const ACTION = "a:"

/** Everything `defineScreens` resolved from its arguments, for the functions below. */
interface Setup<K extends string> {
  readonly screens: { readonly [P in K]: Screen<K> }
  readonly options: ScreensOptions<K>
  readonly isId: (id: string) => id is K
  readonly start: K
  readonly prefix: string
  readonly backLabel: string | false
}

// --- navigation stack (only with a store) ------------------------------------

const readStack = async <K extends string>(
  setup: Setup<K>,
  chatId: number | undefined
): Promise<K[]> => {
  const { store } = setup.options
  if (!store || chatId === undefined) return []
  return ((await store.get(chatId)) ?? []).filter(setup.isId)
}

const writeStack = async <K extends string>(
  setup: Setup<K>,
  chatId: number | undefined,
  stack: K[]
): Promise<void> => {
  const { store, max_stack = 20 } = setup.options
  if (store && chatId !== undefined) await store.set(chatId, stack.slice(-max_stack))
}

/** Where Back from `id` leads: top of the stack, or the static parent. */
const backTargetOf = <K extends string>(
  setup: Setup<K>,
  id: K,
  stack: readonly K[]
): K | undefined => (setup.options.store ? stack[stack.length - 1] : setup.screens[id].parent)

// --- rendering ---------------------------------------------------------------

/** The screen's rows, Back, then the footer; action buttons are numbered across all of them. */
const keyboardOf = <K extends string>(
  setup: Setup<K>,
  id: K,
  buttons: ScreenButtons<K> | undefined,
  backTo: K | undefined
): InlineKeyboardButton[][] => {
  const { prefix, backLabel } = setup
  let index = 0
  const toButton = (b: ScreenButton<K>): InlineKeyboardButton => {
    const position = index++
    if ("next" in b) return { text: b.label, callback_data: `${prefix}${GO}${id}:${b.next}` }
    if ("url" in b) return { text: b.label, url: b.url }
    return { text: b.label, callback_data: `${prefix}${ACTION}${id}:${position}` }
  }
  const own = toRows(buttons).map((row) => row.map(toButton))
  const back =
    backLabel !== false && backTo !== undefined
      ? [[{ text: backLabel, callback_data: `${prefix}${BACK}${id}` }]]
      : []
  const footer = toRows(setup.options.footer).map((row) => row.map(toButton))
  return [...own, ...back, ...footer]
}

const renderWithBack = async <K extends string>(
  setup: Setup<K>,
  id: K,
  input: ScreenInput,
  backTo: K | undefined
): Promise<RenderedScreen> => {
  const screen = setup.screens[id]
  const [text, buttons] = await Promise.all([
    resolve(screen.text, input),
    resolve(screen.buttons, input)
  ])
  const parse_mode = screen.parse_mode ?? setup.options.parse_mode
  return {
    text,
    reply_markup: { inline_keyboard: keyboardOf(setup, id, buttons, backTo) },
    ...(parse_mode ? { parse_mode } : {})
  }
}

const markupOf = (rendered: RenderedScreen) => ({
  reply_markup: rendered.reply_markup,
  ...(rendered.parse_mode ? { parse_mode: rendered.parse_mode } : {})
})

// --- entry points ------------------------------------------------------------

const openScreen =
  <K extends string>(setup: Setup<K>, id: K) =>
  async (input: HandlerInput<Message>): Promise<BotResponse> => {
    await writeStack(setup, chatIdOf(input), [])
    const rendered = await renderWithBack(setup, id, input, undefined)
    await setup.options.onEnter?.(id, input)
    return input.ctx.reply(rendered.text, markupOf(rendered))
  }

const showScreen = async <K extends string>(
  setup: Setup<K>,
  id: K,
  input: HandlerInput<CallbackQuery>,
  stack: K[]
): Promise<BotResponse> => {
  const rendered = await renderWithBack(setup, id, input, backTargetOf(setup, id, stack))
  await setup.options.onEnter?.(id, input)
  return input.ctx.editMessageText(rendered.text, markupOf(rendered))
}

// --- taps --------------------------------------------------------------------

const goTo = async <K extends string>(
  setup: Setup<K>,
  input: HandlerInput<CallbackQuery>,
  args: string
): Promise<BotResponse> => {
  const [from, to] = args.split(":")
  if (!to || !setup.isId(to)) return showScreen(setup, setup.start, input, [])
  const chatId = chatIdOf(input)
  const stack = await readStack(setup, chatId)
  if (from && setup.isId(from) && from !== to) stack.push(from)
  await writeStack(setup, chatId, stack)
  return showScreen(setup, to, input, stack)
}

const goBack = async <K extends string>(
  setup: Setup<K>,
  input: HandlerInput<CallbackQuery>,
  current: string
): Promise<BotResponse> => {
  const chatId = chatIdOf(input)
  const stack = await readStack(setup, chatId)
  const target = setup.isId(current) ? backTargetOf(setup, current, stack) : undefined
  const popped = stack.slice(0, -1)
  await writeStack(setup, chatId, popped)
  return showScreen(setup, target ?? setup.start, input, popped)
}

const runAction = async <K extends string>(
  setup: Setup<K>,
  input: HandlerInput<CallbackQuery>,
  args: string
): Promise<HandlerResult> => {
  const [screenId, indexRaw] = args.split(":")
  const index = Number(indexRaw)
  if (screenId && setup.isId(screenId) && Number.isInteger(index)) {
    const buttons = await resolve(setup.screens[screenId].buttons, input)
    const all = [...toRows(buttons).flat(), ...toRows(setup.options.footer).flat()]
    const button = all[index]
    if (button && "action" in button) return button.action(input)
  }
  return input.ctx.answerCallbackQuery()
}

const onCallback =
  <K extends string>(setup: Setup<K>) =>
  async (input: HandlerInput<CallbackQuery>): Promise<HandlerResult> => {
    // The guard in `callbackHandlers` matched on `data`, so it is present here.
    const data = (input.payload.data ?? "").slice(setup.prefix.length)
    if (data.startsWith(GO)) return goTo(setup, input, data.slice(GO.length))
    if (data.startsWith(BACK)) return goBack(setup, input, data.slice(BACK.length))
    if (data.startsWith(ACTION)) return runAction(setup, input, data.slice(ACTION.length))
    return showScreen(setup, setup.start, input, [])
  }

export function defineScreens<K extends string>(
  screens: { readonly [P in K]: Screen<NoInfer<K>> },
  options: ScreensOptions<NoInfer<K>> = {}
): Screens<K> {
  const isId = (id: string): id is K => Object.prototype.hasOwnProperty.call(screens, id)
  const ids = Object.keys(screens).filter(isId)
  const [first] = ids
  if (first === undefined) throw new Error("defineScreens: at least one screen is required")

  const setup: Setup<K> = {
    screens,
    options,
    isId,
    start: options.start ?? first,
    prefix: options.prefix ?? "s:",
    backLabel: options.back === undefined ? "‹ Back" : options.back
  }
  const command = options.command === undefined ? "/start" : options.command
  const open = (id: K) => openScreen(setup, id)

  const messageHandlers: GuardedHandler<Message>[] =
    command === false
      ? []
      : [{ match: ({ ctx }) => ctx.command === command, handle: open(setup.start) }]
  const callbackHandlers: GuardedHandler<CallbackQuery>[] = [
    {
      match: ({ payload }) => payload.data?.startsWith(setup.prefix) ?? false,
      handle: onCallback(setup)
    }
  ]
  const plugin = (bot: Bot): Bot => bot.onMessage(messageHandlers).onCallbackQuery(callbackHandlers)

  return Object.assign(plugin, {
    ids,
    start: setup.start,
    render: (id: K, input: ScreenInput) => renderWithBack(setup, id, input, screens[id].parent),
    open,
    messageHandlers,
    callbackHandlers
  })
}
