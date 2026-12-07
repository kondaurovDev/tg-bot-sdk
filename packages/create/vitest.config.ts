import { fileURLToPath } from "node:url"

import { defineConfig } from "vitest/config"

const dist = (path: string) => fileURLToPath(new URL(`../${path}`, import.meta.url))

export default defineConfig({
  resolve: {
    // The templates' own tests run here against this repo's builds
    alias: [
      { find: /^~\//, replacement: fileURLToPath(new URL("src/", import.meta.url)) },
      { find: /^tsgram$/, replacement: dist("tsgram/dist/index.js") },
      { find: /^tsgram\/client$/, replacement: dist("tsgram/dist/client.js") },
      { find: /^tsgram\/api$/, replacement: dist("tsgram/dist/api.js") },
      { find: /^@tsgram\/emulator$/, replacement: dist("emulator/dist/index.js") }
    ]
  },
  test: {
    include: ["test/**/*.test.ts", "templates/*/test/**/*.test.ts"],
    testTimeout: 30000
  }
})
