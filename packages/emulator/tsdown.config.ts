import { defineConfig } from "tsdown"

export default defineConfig({
  // `@tsgram/emulator` and `@tsgram/emulator/node` (`serve`)
  entry: { index: "src/index.ts", node: "src/http/node.ts" },
  format: ["esm", "cjs"],
  dts: true,
  // The main entry runs anywhere `fetch` does: no Node built-ins, no syntax
  // lowering. Only the `node` entry imports them, and they stay imports
  platform: "neutral",
  target: false,
  deps: { neverBundle: [/^node:/] },
  // `.js` for ESM (the package is "type": "module"), `.cjs`, `.d.ts`
  fixedExtension: false
})
