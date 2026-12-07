import { srcLayout } from "./layout.ts"

// Loaded by oxlint itself (`jsPlugins` in the root .oxlintrc.json), so imports
// carry their `.ts`: Node strips the types, nothing bundles it.
export default {
  meta: { name: "repo" },
  rules: { "src-layout": srcLayout }
}
