/**
 * @module rich-blocks
 * Rich messages (Bot API 10.1+) as React elements: the blocks, with the
 * RichText inside them drawn by `rich-text`. Media blocks are named, not shown.
 */
import type {
  RichBlock,
  RichBlockListItem,
  RichBlockTable,
  RichMessage,
  RichText
} from "tsgram/api"
import { Fragment, type ReactNode } from "react"

import { renderRichText, RichButton } from "./rich-text"
import type { RenderHandlers } from "./text"

const ListItem = ({ item, h }: { item: RichBlockListItem; h: RenderHandlers }) => (
  <li>
    {item.has_checkbox && (
      <span className="tgc-rich-checkbox">{item.is_checked ? "☑ " : "☐ "}</span>
    )}
    {renderRichBlocks(item.blocks, h)}
  </li>
)

const Table = ({ block, h }: { block: RichBlockTable; h: RenderHandlers }) => (
  <div className="tgc-rich-table-wrap">
    <table className="tgc-rich-table">
      {block.caption !== undefined && (
        <caption className="tgc-rich-table-caption">{renderRichText(block.caption, h)}</caption>
      )}
      <tbody>
        {block.cells.map((row, r) => (
          <tr key={r}>
            {row.map((cell, c) => {
              const Cell = cell.is_header ? "th" : "td"
              return (
                <Cell
                  key={c}
                  colSpan={cell.colspan}
                  rowSpan={cell.rowspan}
                  style={{ textAlign: cell.align }}
                >
                  {renderRichText(cell.text, h)}
                </Cell>
              )
            })}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
)

const credit = (text: RichText | undefined, h: RenderHandlers) =>
  text !== undefined && <div className="tgc-rich-credit">{renderRichText(text, h)}</div>

const justify: Record<"left" | "center" | "right", string> = {
  left: "flex-start",
  center: "center",
  right: "flex-end"
}

const renderBlock = (block: RichBlock, h: RenderHandlers): ReactNode => {
  switch (block.type) {
    case "paragraph":
      return <p className="tgc-rich-p">{renderRichText(block.text, h)}</p>
    case "heading": {
      const size = Math.min(Math.max(block.size || 1, 1), 3)
      return <p className={`tgc-rich-h tgc-rich-h${size}`}>{renderRichText(block.text, h)}</p>
    }
    case "pre":
      return (
        <pre className="tgc-pre">
          {block.language && <span className="tgc-rich-pre-lang">{block.language}</span>}
          {renderRichText(block.text, h)}
        </pre>
      )
    case "footer":
      return <p className="tgc-rich-footer">{renderRichText(block.text, h)}</p>
    case "divider":
      return <hr className="tgc-rich-divider" />
    case "blockquote":
    case "expandable_blockquote":
      return (
        <div className="tgc-quote">
          {renderRichBlocks(block.blocks, h)}
          {credit(block.credit, h)}
        </div>
      )
    case "pullquote":
      return (
        <div className="tgc-quote">
          {renderRichText(block.text, h)}
          {credit(block.credit, h)}
        </div>
      )
    case "list": {
      const items = block.items.map((item, i) => <ListItem key={i} item={item} h={h} />)
      const ordered = block.items.some((i) => i.value !== undefined || i.type !== undefined)
      return ordered ? (
        <ol className="tgc-rich-list">{items}</ol>
      ) : (
        <ul className="tgc-rich-list">{items}</ul>
      )
    }
    case "details":
      return (
        <details className="tgc-rich-details" open={block.is_open}>
          <summary>{renderRichText(block.summary, h)}</summary>
          {renderRichBlocks(block.blocks, h)}
        </details>
      )
    case "table":
      return <Table block={block} h={h} />
    case "buttons":
      return (
        <div
          className="tgc-rich-btn-row"
          style={{ justifyContent: justify[block.align ?? "left"] }}
        >
          {block.buttons.map((button, i) => (
            <RichButton key={i} button={button} h={h} />
          ))}
        </div>
      )
    case "thinking":
      return <p className="tgc-thinking">{renderRichText(block.text, h) || "Thinking…"}</p>
    default:
      // Media blocks (photo, video, collage, map, …) are named, not shown
      return <p className="tgc-rich-unsupported">[{block.type}]</p>
  }
}

export const renderRichBlocks = (blocks: readonly RichBlock[], h: RenderHandlers): ReactNode =>
  blocks.map((block, i) => <Fragment key={i}>{renderBlock(block, h)}</Fragment>)

export const RichMessageView = ({ rich, h }: { rich: RichMessage; h: RenderHandlers }) => (
  <div className="tgc-rich" dir={rich.is_rtl ? "rtl" : undefined}>
    {renderRichBlocks(rich.blocks, h)}
  </div>
)
