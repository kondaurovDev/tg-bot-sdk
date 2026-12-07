import { describe, expect, it } from "vitest"

import { sdkTypeLibs } from "../../src/editor/sdk-types"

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
