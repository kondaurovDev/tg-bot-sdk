import { describe, expect, it } from "vitest"

import { initialLogs, logsReducer, type LogsState } from "../src/logs"
import type { WorkerEvent } from "../src/protocol"
import { rewriteSdkImports } from "../src/sdk-imports"
import { sdkTypeLibs } from "../src/sdk-types"

const SDK = new Set(["tsgram", "tsgram/api"])

describe("rewriteSdkImports", () => {
  it("reads named, namespace and default imports from the bundled SDK", () => {
    const code = [
      `import { createBot, defineScreens as screens } from "tsgram";`,
      `import * as api from "tsgram/api"`,
      `import bot from "tsgram"`
    ].join("\n")

    expect(rewriteSdkImports(code, SDK).split("\n")).toEqual([
      `const { createBot, defineScreens: screens } = globalThis.__TG_BOT_SDK__["tsgram"];`,
      `const api = globalThis.__TG_BOT_SDK__["tsgram/api"];`,
      `const bot = globalThis.__TG_BOT_SDK__["tsgram"].default ?? globalThis.__TG_BOT_SDK__["tsgram"];`
    ])
  })

  it("leaves other imports alone", () => {
    const code = `import { z } from "zod"`
    expect(rewriteSdkImports(code, SDK)).toBe(code)
  })
})

describe("sdkTypeLibs", () => {
  const libs = sdkTypeLibs({
    "../../tsgram/dist/index.d.ts": `import { Update } from "./index-AbC_1.js";\nexport { Update };`,
    "../../tsgram/dist/api.d.ts": `export { Update } from "./index-AbC_1.js";`,
    "../../tsgram/dist/index-AbC_1.d.ts": `interface Update {}\nexport { Update };`
  })

  it("declares the entry points under the names a bot imports", () => {
    expect(libs).toContain(
      `declare module "tsgram" {\nimport { Update } from "tsgram/dist/index-AbC_1";\nexport { Update };\n}`
    )
    expect(libs).toContain(
      `declare module "tsgram/api" {\nexport { Update } from "tsgram/dist/index-AbC_1";\n}`
    )
  })

  it("declares a shared chunk as a module the entry points can import", () => {
    expect(libs).toContain(
      `declare module "tsgram/dist/index-AbC_1" {\ninterface Update {}\nexport { Update };\n}`
    )
  })

  it("keeps the names the packages had before 2.0", () => {
    expect(libs).toContain(`declare module "@effect-ak/tg-bot" {\nexport * from "tsgram"\n}`)
    expect(libs).toContain(
      `declare module "@effect-ak/tg-bot-api" {\nexport * from "tsgram/api"\n}`
    )
  })
})

describe("logsReducer", () => {
  const apply = (events: WorkerEvent[], state: LogsState = initialLogs) =>
    events.reduce((s, event) => logsReducer(s, { type: "event", event }), state)

  it("counts handle results and failed actions per run", () => {
    const state = apply([
      {
        type: "handle-result",
        updateType: "message",
        status: "handled",
        responseType: "message",
        duration: 2
      },
      { type: "handle-result", updateType: "message", status: "no_handler", duration: 1 },
      { type: "action-error", error: "no such button" }
    ])

    expect(state.stats).toEqual({ handled: 1, ignored: 0, noHandler: 1, errors: 1 })
    expect(state.entries.map((e) => e.text)).toEqual([
      "on_message → handled → message 2ms",
      "on_message → no handler",
      "no such button"
    ])
    expect(logsReducer(state, { type: "new-run" }).stats.handled).toBe(0)
  })

  it("summarizes updates", () => {
    const state = apply([
      {
        type: "update",
        update: {
          update_id: 1,
          message: {
            message_id: 1,
            date: 0,
            chat: { id: 1, type: "private" },
            from: { id: 1, is_bot: false, first_name: "You" },
            text: "/start"
          }
        }
      }
    ])
    expect(state.entries[0]).toMatchObject({ kind: "update", text: "@You: /start" })
  })
})

describe("share links", () => {
  it("round-trips code through the link", async () => {
    const { decodeCode, encodeCode } = await import("../src/share")
    const code = `import { createBot } from "tsgram"\n// ✓ unicode — dashes\n`.repeat(20)
    const encoded = await encodeCode(code)
    expect(encoded).toMatch(/^[\w-]+$/)
    expect(encoded.length).toBeLessThan(code.length)
    expect(await decodeCode(encoded)).toBe(code)
    expect(await decodeCode("not-a-link")).toBeNull()
  })

  it("reads ?example= and #code=, and builds links back", async () => {
    const { readShareLink, shareLink } = await import("../src/share")
    expect(readShareLink(new URL("https://x.dev/playground/?example=rich#code=abc"))).toEqual({
      example: "rich.ts",
      code: "abc"
    })
    expect(readShareLink(new URL("https://x.dev/playground/"))).toEqual({})
    const base = new URL("https://x.dev/playground/?example=old#code=zzz")
    expect(shareLink(base, "dice.ts", null)).toBe("https://x.dev/playground/?example=dice")
    expect(shareLink(base, "dice.ts", "q1")).toBe("https://x.dev/playground/?example=dice#code=q1")
  })
})
