import { describe, expect, it } from "vitest"

import { rewriteSdkImports } from "../../src/runner/sdk-imports"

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
