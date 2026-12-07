/**
 * @module spec-check
 * A value against a type of the spec, recursively: fields, enums, arrays,
 * refs and unions (by their discriminator, or the member the value fits
 * best). Nothing here knows a method or a type by name.
 */
import { describeType, isRecord, typeName, type At, type Issue } from "./issues"
import { isInterface, type SpecDecl, type SpecField, type SpecType } from "./spec"

export type Decls = ReadonlyMap<string, SpecDecl>

const fitsPrimitive = (name: string, value: unknown): boolean => {
  if (name === "integer") return Number.isInteger(value)
  if (name === "float") return typeof value === "number"
  if (name === "bytes") return false
  return typeof value === name
}

/** Whether `value` is the kind of thing `type` describes, looking no deeper. */
export const fits = (decls: Decls, type: SpecType, value: unknown): boolean => {
  switch (type.kind) {
    case "primitive":
      return fitsPrimitive(type.name, value)
    case "enum":
      return typeof value === "string"
    case "array":
      return Array.isArray(value)
    case "object":
      return isRecord(value)
    case "union":
      return type.members.some((member) => fits(decls, member, value))
    case "ref": {
      const decl = decls.get(type.name)
      if (!decl) return false
      return isInterface(decl) ? isRecord(value) : fits(decls, decl.type, value)
    }
    case "raw":
      return true
  }
}

const fieldAt = (owner: string, at: At, name: string): At => ({
  where: `${owner}.${name}`,
  path: `${at.path}.${name}`
})

/** The declared fields of an object (`owner` names it in the spec), then the ones it has extra. */
const checkFields = (
  decls: Decls,
  fields: readonly SpecField[],
  value: Record<string, unknown>,
  at: At & { owner: string }
): Issue[] => {
  const issues = fields.flatMap((field): Issue[] => {
    const place = fieldAt(at.owner, at, field.name)
    if (field.name in value) return check(decls, field.type, value[field.name], place)
    if (!field.required) return []
    const message = `required ${describeType(field.type)} is absent`
    return [{ kind: "missing-field", ...place, message }]
  })
  const known = new Set(fields.map((field) => field.name))
  const extra = Object.keys(value).filter((key) => !known.has(key))
  return [
    ...issues,
    ...extra.map((key): Issue => ({
      kind: "unknown-field",
      ...fieldAt(at.owner, at, key),
      message: `the spec has no such field (it holds ${typeName(value[key])})`
    }))
  ]
}

/** The member a discriminated union's value belongs to, by its tag. */
const variantOf = (
  decls: Decls,
  members: readonly SpecType[],
  discriminator: string,
  tag: unknown
): SpecType | undefined =>
  members.find((member) => {
    if (member.kind !== "ref") return false
    const decl = decls.get(member.name)
    if (!decl || !isInterface(decl)) return false
    const field = decl.fields.find((f) => f.name === discriminator)
    return field?.type.kind === "enum" && field.type.values.some((v) => v === tag)
  })

type UnionType = Extract<SpecType, { kind: "union" }>

const checkUnion = (decls: Decls, type: UnionType, value: unknown, at: At): Issue[] => {
  if (type.discriminator !== undefined && isRecord(value)) {
    const tag = value[type.discriminator]
    const variant = variantOf(decls, type.members, type.discriminator, tag)
    if (variant) return check(decls, variant, value, at)
    return [
      {
        kind: "unknown-variant",
        where: `${at.where}.${type.discriminator}`,
        path: `${at.path}.${type.discriminator}`,
        message: `"${String(tag)}" names none of ${describeType(type)}`
      }
    ]
  }
  // No tag to go by: the member the value fits best is the one to report on
  let best: Issue[] | undefined
  for (const member of type.members) {
    if (!fits(decls, member, value)) continue
    const issues = check(decls, member, value, at)
    if (issues.length === 0) return []
    if (!best || issues.length < best.length) best = issues
  }
  return best ?? []
}

const checkRef = (decls: Decls, name: string, value: unknown, at: At): Issue[] => {
  const decl = decls.get(name)
  if (!decl) return []
  if (!isInterface(decl)) return check(decls, decl.type, value, { where: name, path: at.path })
  return isRecord(value) ? checkFields(decls, decl.fields, value, { ...at, owner: name }) : []
}

/** Issues of `value` against `type`, a value that fits it at the top already. */
const checkInside = (decls: Decls, type: SpecType, value: unknown, at: At): Issue[] => {
  switch (type.kind) {
    case "primitive":
    case "raw":
      return []
    case "enum": {
      if (type.values.some((v) => v === value)) return []
      const message = `"${String(value)}" is not one of ${describeType(type)}`
      return [{ kind: "unknown-enum-value", ...at, message }]
    }
    case "array":
      return Array.isArray(value)
        ? value.flatMap((item, i) =>
            check(decls, type.element, item, { where: at.where, path: `${at.path}[${i}]` })
          )
        : []
    case "object":
      return isRecord(value)
        ? checkFields(decls, type.fields, value, { ...at, owner: at.where })
        : []
    case "ref":
      return checkRef(decls, type.name, value, at)
    case "union":
      return checkUnion(decls, type, value, at)
  }
}

/** Issues of `value` against `type`; `at.where` names the spec place of the value itself. */
export const check = (decls: Decls, type: SpecType, value: unknown, at: At): Issue[] => {
  if (!fits(decls, type, value)) {
    const message = `expected ${describeType(type)}, got ${typeName(value)}`
    return [{ kind: "wrong-type", ...at, message }]
  }
  return checkInside(decls, type, value, at)
}
