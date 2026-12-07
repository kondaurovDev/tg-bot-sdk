/**
 * @module spec-issues
 * What a check finds. An issue never quotes the response (no ids, names or
 * texts), only where in the spec and in the response it was found: the
 * report is safe in a public CI log.
 */
import type { SpecType } from "./spec"

export type IssueKind =
  /** A field the spec requires did not come: the type promises what is not there. */
  | "missing-field"
  /** A value of another type than the spec says. */
  | "wrong-type"
  /** A field the spec does not know: the docs (or the scraper) are behind the API. */
  | "unknown-field"
  /** A string outside the values the spec lists for the field. */
  | "unknown-enum-value"
  /** A union member the spec does not list, by its discriminator. */
  | "unknown-variant"

export interface Issue {
  readonly kind: IssueKind
  /** Place in the spec, stable from response to response: `User.first_name`. */
  readonly where: string
  /** Place in this response: `result.chat.first_name`. */
  readonly path: string
  readonly message: string
}

/** Where a value sits: in the spec (`where`) and in the response (`path`). */
export interface At {
  readonly where: string
  readonly path: string
}

export const formatIssue = (issue: Issue): string =>
  `[${issue.kind}] ${issue.where}: ${issue.message} (at ${issue.path})`

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

export const typeName = (value: unknown): string => {
  if (value === null) return "null"
  if (Array.isArray(value)) return "array"
  if (typeof value === "number") return Number.isInteger(value) ? "integer" : "float"
  return typeof value
}

export const describeType = (type: SpecType): string => {
  switch (type.kind) {
    case "primitive":
    case "ref":
      return type.name
    case "array":
      return `array of ${describeType(type.element)}`
    case "union":
      return type.members.map(describeType).join(" | ")
    case "enum":
      return type.values.map((v) => `"${v}"`).join(" | ")
    case "object":
      return "object"
    case "raw":
      return type.ts
  }
}
