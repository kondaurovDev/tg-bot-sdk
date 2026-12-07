/**
 * @module rich-text
 * The recursive RichText of rich messages (Bot API 10.1+) as React
 * elements, and the buttons it can hold.
 */
import type { RichMessageButton, RichText } from "tsgram/api"
import { Fragment, type ReactNode } from "react"

import type { RenderHandlers } from "./text"

/** One RichText object: neither plain text nor a list of parts. */
type RichTextNode = Exclude<RichText, string | RichText[]>

const link = (href: string, inner: ReactNode) => (
  <a href={href} target="_blank" rel="noopener" className="tgc-link">
    {inner}
  </a>
)

const entity = (inner: ReactNode) => <span className="tgc-entity">{inner}</span>

/** The kinds that only style the text inside them. */
const STYLES: Partial<Record<RichTextNode["type"], (inner: ReactNode) => ReactNode>> = {
  bold: (inner) => <strong>{inner}</strong>,
  italic: (inner) => <em>{inner}</em>,
  underline: (inner) => <u>{inner}</u>,
  strikethrough: (inner) => <s>{inner}</s>,
  spoiler: (inner) => <span className="tgc-spoiler">{inner}</span>,
  code: (inner) => <code className="tgc-code">{inner}</code>,
  marked: (inner) => <mark>{inner}</mark>,
  subscript: (inner) => <sub>{inner}</sub>,
  superscript: (inner) => <sup>{inner}</sup>,
  date_time: (inner) => <span className="tgc-datetime">{inner}</span>,
  mention: entity,
  hashtag: entity,
  cashtag: entity
}

const renderNode = (text: RichTextNode, h: RenderHandlers): ReactNode => {
  const style = STYLES[text.type]
  if (style !== undefined && "text" in text) return style(renderRichText(text.text, h))
  switch (text.type) {
    case "url":
      return link(text.url, renderRichText(text.text, h))
    case "email_address":
      return link(`mailto:${text.email_address}`, renderRichText(text.text, h))
    case "phone_number":
      return link(`tel:${text.phone_number}`, renderRichText(text.text, h))
    case "bot_command":
      return (
        <button
          type="button"
          className="tgc-command"
          data-command={text.bot_command}
          onClick={() => h.command(text.bot_command)}
        >
          {renderRichText(text.text, h)}
        </button>
      )
    case "button":
      return <RichButton button={text.button} h={h} />
    case "custom_emoji":
      return text.alternative_text
    case "mathematical_expression":
      return <code className="tgc-code">{text.expression}</code>
    case "anchor":
      return null
    default:
      // text_mention, references, anchors links, card numbers, TON addresses
      return renderRichText(text.text, h)
  }
}

export const renderRichText = (text: RichText | undefined, h: RenderHandlers): ReactNode => {
  if (text === undefined) return null
  if (typeof text === "string") return text
  if (Array.isArray(text)) {
    return text.map((part, i) => <Fragment key={i}>{renderRichText(part, h)}</Fragment>)
  }
  return renderNode(text, h)
}

/** What a tap on the button does, and the attribute tests find it by. */
const pressOf = (button: RichMessageButton, h: RenderHandlers) => {
  const { callback_data, copy_text } = button
  if (callback_data) {
    return { "data-callback": callback_data, onClick: () => h.callback(callback_data) }
  }
  if (copy_text) return { "data-copy": copy_text.text, onClick: () => h.copy(copy_text.text) }
  return undefined
}

export const RichButton = ({ button, h }: { button: RichMessageButton; h: RenderHandlers }) => {
  const className = `tgc-rich-btn${button.style ? ` tgc-rich-btn-${button.style}` : ""}`
  const label = renderRichText(button.text, h)
  if (button.url) {
    return (
      <a href={button.url} target="_blank" rel="noopener" className={className}>
        {label}
      </a>
    )
  }
  const press = pressOf(button, h)
  return (
    <button type="button" className={className} disabled={press === undefined} {...press}>
      {label}
    </button>
  )
}
