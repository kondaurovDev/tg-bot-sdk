import { describe, expect, it } from "vitest"

import { escapeHtml, rawHtml, tgHtml } from "~/client/html"

describe("tgHtml", () => {
  it("escapes what Telegram's HTML takes for markup", () => {
    expect(escapeHtml(`a < b && c > "d"`)).toBe(`a &lt; b &amp;&amp; c &gt; "d"`)
  })

  it("escapes every value and leaves the template's own tags", () => {
    const name = "<script>Ann & Bob</script>"
    expect(tgHtml`<b>${name}</b> has ${3} items`).toBe(
      "<b>&lt;script&gt;Ann &amp; Bob&lt;/script&gt;</b> has 3 items"
    )
  })

  it("renders nothing for null, undefined and booleans", () => {
    const admin = false
    expect(tgHtml`a${null}b${undefined}c${admin && "!"}d${true}`).toBe("abcd")
  })

  it("puts in raw markup as it is, and an array item by item", () => {
    const items = ["<x>", "y"].map((item) => rawHtml(tgHtml`• ${item}\n`))
    expect(tgHtml`<b>List</b>\n${items}${["&", 1]}`).toBe("<b>List</b>\n• &lt;x&gt;\n• y\n&amp;1")
  })

  it("keeps the spaces and line breaks of the template: they are the message", () => {
    expect(tgHtml`one  two\n\n   three`).toBe("one  two\n\n   three")
  })

  it("a template without values is the text itself", () => {
    expect(tgHtml`<i>plain</i>`).toBe("<i>plain</i>")
  })
})
