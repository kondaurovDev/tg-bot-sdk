/**
 * @module split
 * The divider between the editor and the side pane: dragging it sets the
 * editor's share of the width, which the stylesheet reads.
 */
import { useEffect, useRef, useState, type PointerEvent, type RefObject } from "react"

const MIN_PERCENT = 25
const MAX_PERCENT = 75

const percentAt = (x: number, rect: DOMRect) =>
  Math.max(MIN_PERCENT, Math.min(MAX_PERCENT, ((x - rect.left) / rect.width) * 100))

/** Follow the pointer until it is released, setting the width as it moves. */
const followPointer = (
  main: RefObject<HTMLElement | null>,
  setWidth: (percent: number) => void,
  onEnd: () => void
) => {
  const onMove = (move: globalThis.PointerEvent) => {
    const rect = main.current?.getBoundingClientRect()
    if (rect) setWidth(percentAt(move.clientX, rect))
  }
  const onUp = () => {
    onEnd()
    window.removeEventListener("pointermove", onMove)
    window.removeEventListener("pointerup", onUp)
    window.removeEventListener("pointercancel", onUp)
  }
  window.addEventListener("pointermove", onMove)
  window.addEventListener("pointerup", onUp)
  window.addEventListener("pointercancel", onUp)
}

export const useSplit = () => {
  const main = useRef<HTMLElement>(null)
  const [width, setWidth] = useState(60)
  const [dragging, setDragging] = useState(false)

  // The split's position, read by the stylesheet
  useEffect(() => {
    main.current?.style.setProperty("--pg-editor-width", `${width}%`)
  }, [width])

  const startDrag = (event: PointerEvent) => {
    event.preventDefault()
    setDragging(true)
    followPointer(main, setWidth, () => setDragging(false))
  }
  return { main, dragging, startDrag }
}
