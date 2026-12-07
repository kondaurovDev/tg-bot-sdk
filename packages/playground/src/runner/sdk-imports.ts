/**
 * @module sdk-imports
 * The visitor's compiled bot imports the SDK by package name; the worker
 * runs it as a blob module with no network, so those imports are
 * rewritten to read the SDK the worker bundles from `globalThis`.
 */

export const SDK_GLOBAL = "__TG_BOT_SDK__"

/**
 * What the SDK's entry points were called before 2.0, when they were three
 * packages. Code a visitor saved or shared back then still imports these,
 * so the editor and the worker know both names.
 */
export const LEGACY_SDK_IMPORTS: Readonly<Record<string, string>> = {
  "@effect-ak/tg-bot": "tsgram",
  "@effect-ak/tg-bot-client": "tsgram/client",
  "@effect-ak/tg-bot-api": "tsgram/api"
}

/**
 * Rewrite `import … from "<package>"` for the given packages into reads
 * of `globalThis.__TG_BOT_SDK__["<package>"]`. Other imports stay.
 */
export const rewriteSdkImports = (code: string, packages: ReadonlySet<string>): string => {
  const importRe = /import\s*(?:(\*\s*as\s+\w+)|\{([^}]*)\}|(\w+))\s*from\s*["']([^"']+)["'];?/g
  // The captures, in order; the offset and the input after them are not read
  return code.replace(importRe, (statement: string, ...captures: (string | undefined)[]) => {
    const [namespace, named, defaultName, specifier] = captures
    if (specifier === undefined || !packages.has(specifier)) return statement
    const source = `globalThis.${SDK_GLOBAL}[${JSON.stringify(specifier)}]`
    if (namespace) return `const ${namespace.replace(/\*\s*as\s+/, "")} = ${source};`
    if (named !== undefined) return `const {${named.replaceAll(/\s+as\s+/g, ": ")}} = ${source};`
    return `const ${defaultName ?? "_default"} = ${source}.default ?? ${source};`
  })
}
