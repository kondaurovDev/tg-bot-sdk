import { readdirSync } from "node:fs"
import { basename, dirname, sep } from "node:path"
import type { RuleTester } from "oxlint/plugins-dev"

type Rule = Parameters<RuleTester["run"]>[1]

const listings = new Map<string, string[]>()
const modulesIn = (dir: string): string[] => {
  let listed = listings.get(dir)
  if (listed === undefined) {
    listed = readdirSync(dir).filter((name) => /\.tsx?$/.test(name) && !name.endsWith(".d.ts"))
    listings.set(dir, listed)
  }
  return listed
}

/**
 * What is wrong with where a file sits, if anything: the src root holds only
 * the facade `index.ts`, a src folder has more than one module, and the test
 * root holds folders named for the part of src they check.
 */
export const layoutProblem = (filename: string, list = modulesIn): string | undefined => {
  const parts = filename.split(sep)
  const test = parts.lastIndexOf("test")
  if (test >= 0 && parts.length - test === 2) {
    return "test/ holds folders named for what they test (as in src/): move this file into one."
  }
  const src = parts.lastIndexOf("src")
  // Ambient declarations (vite-env.d.ts) are not modules
  if (src < 0 || filename.endsWith(".d.ts")) return undefined
  if (parts.length - src === 2) {
    return basename(filename) === "index.ts"
      ? undefined
      : "src/ holds only the facade index.ts: put this module in a folder of its concept."
  }
  // A folder holding only its index is a facade over modules elsewhere
  const modules = list(dirname(filename))
  return modules.length === 1 && modules[0] !== "index.ts"
    ? "A folder of one module: fold it into a neighbour or give the folder its siblings."
    : undefined
}

export const srcLayout: Rule = {
  meta: {
    type: "suggestion",
    docs: {
      description:
        "src/ is folders by concept beside the facade, no folder of one module; test/ is folders."
    },
    schema: []
  },
  create(context) {
    return {
      Program(node) {
        const problem = layoutProblem(context.filename)
        if (problem !== undefined) context.report({ node, message: problem })
      }
    }
  }
}
