import { defineConfig } from "tsdown"

export default defineConfig({
  // One package, three entry points: `tsgram` is the bot framework,
  // `tsgram/client` the HTTP client, `tsgram/api` the generated types
  entry: {
    index: "src/bot/index.ts",
    client: "src/client/index.ts",
    api: "src/api/index.ts"
  },
  format: ["esm", "cjs"],
  dts: true,
  // Runs anywhere `fetch` does: no Node built-ins, no syntax lowering
  platform: "neutral",
  target: false,
  // `.js` for ESM (the package is "type": "module"), `.cjs`, `.d.ts`
  fixedExtension: false,
  // The entries share chunks (the client inside the framework, the types
  // inside both); keep the real names on what the chunks export, so the
  // declarations stay readable
  outputOptions: { minifyInternalExports: false }
})
