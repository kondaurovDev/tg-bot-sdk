/**
 * @module html
 * Text for a message sent with `parse_mode: "HTML"`.
 */

/** Escape a text for a message sent with `parse_mode: "HTML"`. */
export const escapeHtml = (text: string): string =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")

/** Markup that {@link tgHtml} puts in as it is; made by {@link rawHtml}. */
export interface RawHtml {
  readonly rawHtml: string
}

/**
 * Marks a string as markup already, so {@link tgHtml} does not escape it: the
 * result of another `tgHtml` template, or tags you wrote yourself.
 */
export const rawHtml = (markup: string): RawHtml => ({ rawHtml: markup })

/** What a `tgHtml` template takes between its tags. */
export type HtmlValue =
  | string
  | number
  | bigint
  | boolean
  | null
  | undefined
  | RawHtml
  | readonly HtmlValue[]

const isRawHtml = (value: object): value is RawHtml => "rawHtml" in value

const render = (value: HtmlValue): string => {
  // What a `condition && text` leaves behind
  if (value === null || value === undefined || typeof value === "boolean") return ""
  if (typeof value === "string") return escapeHtml(value)
  if (typeof value !== "object") return String(value)
  return isRawHtml(value) ? value.rawHtml : value.map(render).join("")
}

/**
 * A message in HTML with every value escaped, so a name with `<` or `&` in it
 * cannot break the message or add tags of its own:
 *
 * ```ts
 * ctx.reply(tgHtml`<b>${user.first_name}</b> wrote: ${text}`, { parse_mode: "HTML" })
 * ```
 *
 * `null`, `undefined` and booleans render as nothing, an array as its items
 * one after another. Markup that must go in unescaped is wrapped in
 * {@link rawHtml}, the result of another `tgHtml` template included:
 *
 * ```ts
 * const items = names.map((name) => rawHtml(tgHtml`• ${name}\n`))
 * tgHtml`<b>Guests</b>\n${items}`
 * ```
 *
 * The tag is not called `html` on purpose: formatters (Prettier, oxfmt) take
 * a template under that name for a web page and rewrite its spaces and line
 * breaks, which in a Telegram message are part of the text.
 */
export const tgHtml = (strings: TemplateStringsArray, ...values: HtmlValue[]): string =>
  strings.reduce((text, part, index) => text + render(values[index - 1]) + part)
