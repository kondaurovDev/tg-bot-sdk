/**
 * @module validate
 * Checks a value Telegram returned against the spec the types are generated
 * from. Nothing here knows a method or a type by name: the spec drives it, so
 * a new Bot API version is covered the moment the spec is regenerated.
 */
import { check, type Decls } from "./check"
import type { Issue } from "./issues"
import { isInterface, type BotApiSpec, type SpecDecl, type SpecType } from "./spec"

export { formatIssue, type Issue, type IssueKind } from "./issues"

/** Camel-case name of a Bot API method, as the spec and the HTTP path spell it. */
export const methodNameOf = (method: string): string =>
  method.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase())

export interface Validator {
  /** Issues of `value` against `type`; `where` names the spec place of the value itself. */
  readonly check: (type: SpecType, value: unknown, where: string, path?: string) => Issue[]
  /** Issues of a method's result; the method in snake_case or camelCase. */
  readonly checkResult: (method: string, result: unknown) => Issue[]
  /** Refs that point at no declaration: a broken spec, not a broken response. */
  readonly danglingRefs: () => string[]
}

/** Every `from -> name` where a type of the spec names a declaration it does not have. */
const danglingRefs = (spec: BotApiSpec, decls: Decls): string[] => {
  const dangling = new Set<string>()
  const visit = (type: SpecType, from: string): void => {
    if (type.kind === "ref" && !decls.has(type.name)) dangling.add(`${from} -> ${type.name}`)
    if (type.kind === "array") visit(type.element, from)
    if (type.kind === "union") type.members.forEach((member) => visit(member, from))
    if (type.kind === "object") {
      type.fields.forEach((field) => visit(field.type, `${from}.${field.name}`))
    }
  }
  for (const decl of spec.types) {
    if (isInterface(decl)) {
      decl.fields.forEach((field) => visit(field.type, `${decl.name}.${field.name}`))
    } else visit(decl.type, decl.name)
  }
  for (const method of spec.methods) {
    visit(method.return, `${method.name}()`)
    method.parameters.forEach((p) => visit(p.type, `${method.name}(${p.name})`))
  }
  return [...dangling]
}

export const makeValidator = (spec: BotApiSpec): Validator => {
  const decls = new Map<string, SpecDecl>(spec.types.map((decl) => [decl.name, decl]))
  const methods = new Map(spec.methods.map((method) => [method.name, method]))
  return {
    check: (type, value, where, path = "result") => check(decls, type, value, { where, path }),
    checkResult: (method, result) => {
      const name = methodNameOf(method)
      const decl = methods.get(name)
      if (!decl) throw new Error(`The spec has no method "${name}"`)
      return check(decls, decl.return, result, { where: `${name}()`, path: "result" })
    },
    danglingRefs: () => danglingRefs(spec, decls)
  }
}
