/**
 * @module sdk-types
 * The SDK's type declarations as Monaco extra libs. `tsgram` builds three
 * entry points that share chunks, so its `dist/` is several `.d.ts` files
 * importing each other by relative path. An ambient module cannot import
 * relatively: each file becomes a module of its own, and the relative
 * specifiers are rewritten to those modules' names.
 */
import { LEGACY_SDK_IMPORTS } from "../runner/sdk-imports"

/** The built files that are the package's entry points, by file name. */
const ENTRY_MODULES: Readonly<Record<string, string>> = {
  index: "tsgram",
  client: "tsgram/client",
  api: "tsgram/api"
}

const moduleNameOf = (file: string): string => ENTRY_MODULES[file] ?? `tsgram/dist/${file}`

/** `../../tsgram/dist/index-B_i-hzIf.d.ts` → `index-B_i-hzIf` */
const fileNameOf = (path: string): string =>
  (path.split("/").at(-1) ?? path).replace(/\.d\.ts$/, "")

const declareModule = (name: string, body: string) => `declare module "${name}" {\n${body}\n}`

/**
 * One `declare module` per built declaration file (keyed by path or file
 * name), then one per name the entry points had before 2.0.
 */
export const sdkTypeLibs = (files: Readonly<Record<string, string>>): string[] => [
  ...Object.entries(files).map(([path, dts]) =>
    declareModule(
      moduleNameOf(fileNameOf(path)),
      dts.replaceAll(
        /(from\s*|import\()"\.\/([^"]+?)\.js"/g,
        (_match, lead: string, file: string) => `${lead}"${moduleNameOf(file)}"`
      )
    )
  ),
  ...Object.entries(LEGACY_SDK_IMPORTS).map(([legacy, current]) =>
    declareModule(legacy, `export * from "${current}"`)
  )
]
