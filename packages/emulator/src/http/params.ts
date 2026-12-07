/**
 * @module http-params
 * The parameters of a Bot API call, from the query string and a JSON,
 * urlencoded or multipart body. Form values are strings on the wire, so they
 * are read back the way the field would have been sent as JSON; file parts
 * stay `File`s and `attach://<name>` points at one.
 */
export type Params = Record<string, unknown>
/** Fields whose value is free text: never read back as a number or a boolean. */
const TEXT_FIELDS = new Set([
  "text",
  "caption",
  "query",
  "title",
  "description",
  "short_description",
  "name",
  "question",
  "explanation",
  "data",
  "payload",
  "emoji",
  "first_name",
  "last_name",
  "address",
  "phone_number",
  "vcard",
  "file_name",
  "url",
  "custom_title",
  "start_parameter"
])

const NUMBER = /^-?\d+(?:\.\d+)?$/

/**
 * A multipart or urlencoded value: everything arrives as a string, so it is
 * read back the way the field would have been sent as JSON.
 */
const coerce = (field: string, value: string): unknown => {
  const first = value.trimStart()[0]
  if (first === "{" || first === "[") {
    try {
      return JSON.parse(value)
    } catch {
      return value
    }
  }
  if (TEXT_FIELDS.has(field)) return value
  if (value === "true") return true
  if (value === "false") return false
  if (NUMBER.test(value)) return Number(value)
  return value
}

const isRecord = (value: unknown): value is Params =>
  value !== null && typeof value === "object" && !Array.isArray(value)

/** Replaces `attach://<name>` strings anywhere in a value with the uploaded part. */
const resolveAttachments = (value: unknown, files: ReadonlyMap<string, File>): unknown => {
  if (typeof value === "string" && value.startsWith("attach://")) {
    return files.get(value.slice("attach://".length)) ?? value
  }
  if (Array.isArray(value)) return value.map((item) => resolveAttachments(item, files))
  if (isRecord(value) && !(value instanceof Blob)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, resolveAttachments(item, files)])
    )
  }
  return value
}

export const readParams = async (request: Request, url: URL): Promise<Params> => {
  const params: Params = {}
  for (const [key, value] of url.searchParams) params[key] = coerce(key, value)
  if (request.method === "GET" || request.method === "HEAD") return params

  const type = request.headers.get("content-type") ?? ""
  if (type.includes("application/json")) {
    const text = await request.text()
    if (text.trim() === "") return params
    const body: unknown = JSON.parse(text)
    return isRecord(body) ? { ...params, ...body } : params
  }
  if (type.includes("multipart/form-data") || type.includes("application/x-www-form-urlencoded")) {
    const form = await request.formData()
    const files = new Map<string, File>()
    for (const [key, value] of form) {
      if (typeof value === "string") params[key] = coerce(key, value)
      else {
        files.set(key, value)
        params[key] = value
      }
    }
    const resolved = resolveAttachments(params, files)
    return isRecord(resolved) ? resolved : params
  }
  return params
}
