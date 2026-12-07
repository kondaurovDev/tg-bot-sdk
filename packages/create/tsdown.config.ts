import { defineConfig } from "tsdown"

export default defineConfig({
  // The command `npm create @tsgram` runs; the shebang stays at the top of the output
  entry: ["src/index.ts"],
  format: ["esm"],
  platform: "node",
  target: "node20",
  // `.js` (the package is "type": "module")
  fixedExtension: false
})
