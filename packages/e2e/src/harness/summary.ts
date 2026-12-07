/**
 * @module harness-summary
 * What a run found, as Markdown for the job summary: the counts, one line per
 * distinct issue, and the methods exercised.
 */
import type { BotApiSpec } from "../spec/spec"
import type { Issue } from "../spec/validate"

export interface FoundIssue extends Issue {
  /** The method whose result had the issue, in camelCase. */
  readonly method: string
}

/** What a harness has seen so far. */
export interface RunRecord {
  readonly called: Map<string, number>
  readonly unexpected: FoundIssue[]
  readonly known: FoundIssue[]
}

/** One line per distinct issue: the same field comes in many responses. */
const distinct = (issues: readonly FoundIssue[]): string[] => [
  ...new Set(issues.map((issue) => `\`${issue.where}\` — ${issue.kind}: ${issue.message}`))
]

const section = (title: string, issues: readonly FoundIssue[]): string[] =>
  issues.length > 0 ? ["", `### ${title}`, "", ...distinct(issues).map((l) => `- ${l}`)] : []

export const summaryOf = (spec: BotApiSpec, run: RunRecord): string => {
  const calls = [...run.called.values()].reduce((sum, n) => sum + n, 0)
  const methods = [...run.called.keys()]
    .sort()
    .map((name) => `\`${name}\``)
    .join(", ")
  return [
    `## Bot API ${spec.version} against the real Telegram`,
    "",
    `- Methods exercised: **${run.called.size}** of ${spec.methods.length}`,
    `- Responses validated: **${calls}**`,
    `- Unexpected differences: **${distinct(run.unexpected).length}**`,
    `- Known differences (\`src/spec/known-drift.ts\`): ${distinct(run.known).length}`,
    ...section("Unexpected differences", run.unexpected),
    ...section("Known differences", run.known),
    "",
    "<details><summary>Methods exercised</summary>",
    "",
    methods,
    "",
    "</details>",
    ""
  ].join("\n")
}
