/**
 * @module content
 * What a bubble shows: a rich message, or the text with its media, the
 * quoted reply and the "via @bot" line.
 */
import type { Message } from "tsgram/api"
import type { ReactNode } from "react"

import { WidgetFrame } from "../widget/frame"
import { ChatDocument, ChatPhoto } from "./media"
import { RichMessageView } from "./rich-blocks"
import { describeMedia, renderEntities, ReplyQuote, textOf, type RenderHandlers } from "./text"

// Widgets, photos and documents are shown; other media get a label
const mediaOf = (message: Message): ReactNode => {
  if (message.widget) {
    return <WidgetFrame message_id={message.message_id} widget={message.widget} />
  }
  if (message.photo) return <ChatPhoto photo={message.photo} />
  if (message.document) return <ChatDocument document={message.document} />
  const label = describeMedia(message)
  return label && <span className="tgc-media">{label} </span>
}

export const MessageContent = ({ message, h }: { message: Message; h: RenderHandlers }) => {
  if (message.rich_message) return <RichMessageView rich={message.rich_message} h={h} />
  const entities = message.entities ?? message.caption_entities ?? []
  return (
    <>
      {message.via_bot?.username && (
        <span className="tgc-via">via @{message.via_bot.username}</span>
      )}
      <ReplyQuote message={message} />
      {mediaOf(message)}
      {renderEntities(textOf(message) ?? "", entities, h)}
    </>
  )
}
