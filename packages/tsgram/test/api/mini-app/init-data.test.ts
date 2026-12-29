import { createHmac } from "node:crypto"
import { describe, expect, it } from "vitest"

import { getWebApp, signInitData, verifyInitData } from "~/api/mini-app"

const botToken = "123456:TEST-TOKEN"
const user = { id: 42, first_name: "Ann", username: "ann", language_code: "en" }
const now = new Date("2026-01-01T12:00:00Z")
const auth_date = Math.floor(now.getTime() / 1000) - 60

/** The algorithm of the docs written a second time, on node:crypto. */
const signedByTheDocs = (fields: Record<string, string>): string => {
  const checkString = Object.keys(fields)
    .sort()
    .map((key) => `${key}=${fields[key]}`)
    .join("\n")
  const secret = createHmac("sha256", "WebAppData").update(botToken).digest()
  const hash = createHmac("sha256", secret).update(checkString).digest("hex")
  return new URLSearchParams({ ...fields, hash }).toString()
}

describe("verifyInitData", () => {
  it("accepts data signed as the docs describe and returns it parsed", async () => {
    const initData = signedByTheDocs({
      user: JSON.stringify(user),
      auth_date: String(auth_date),
      query_id: "AAF",
      start_param: "from-ad",
      chat_type: "private",
      signature: "ed25519"
    })
    expect(await verifyInitData({ initData, botToken, now })).toEqual({
      ok: true,
      data: {
        auth_date,
        hash: new URLSearchParams(initData).get("hash"),
        signature: "ed25519",
        query_id: "AAF",
        start_param: "from-ad",
        chat_type: "private",
        user
      }
    })
  })

  it("verifies what signInitData signs", async () => {
    const chat = { id: -100, type: "supergroup" as const, title: "Team" }
    const initData = await signInitData({ botToken, data: { user, chat, auth_date } })
    const result = await verifyInitData({ initData, botToken, now })
    expect(result).toMatchObject({ ok: true, data: { user, chat, auth_date } })
  })

  it("refuses a field changed after signing", async () => {
    const params = new URLSearchParams(await signInitData({ botToken, data: { user, auth_date } }))
    params.set("user", JSON.stringify({ ...user, id: 1 }))
    expect(await verifyInitData({ initData: params.toString(), botToken, now })).toEqual({
      ok: false,
      reason: "bad-signature"
    })
  })

  it("refuses another bot's data, and a hash that is not hex", async () => {
    const initData = await signInitData({ botToken: "999:OTHER", data: { user, auth_date } })
    expect(await verifyInitData({ initData, botToken, now })).toEqual({
      ok: false,
      reason: "bad-signature"
    })
    expect(await verifyInitData({ initData: "auth_date=1&hash=zz", botToken, now })).toEqual({
      ok: false,
      reason: "bad-signature"
    })
  })

  it("refuses data without a hash: an empty string, a keyboard-button launch", async () => {
    for (const initData of ["", "user=%7B%7D&auth_date=1"]) {
      expect(await verifyInitData({ initData, botToken, now })).toEqual({
        ok: false,
        reason: "missing-hash"
      })
    }
  })

  it("holds a valid signature to maxAge, a day by default", async () => {
    const old = await signInitData({ botToken, data: { user, auth_date: auth_date - 86_400 } })
    expect(await verifyInitData({ initData: old, botToken, now })).toEqual({
      ok: false,
      reason: "expired"
    })
    expect((await verifyInitData({ initData: old, botToken, now, maxAge: 172_800 })).ok).toBe(true)

    const fresh = await signInitData({ botToken, data: { user, auth_date } })
    expect((await verifyInitData({ initData: fresh, botToken, now, maxAge: 30 })).ok).toBe(false)
  })

  it("refuses signed data whose fields are not what the docs describe", async () => {
    for (const fields of [
      { user: "not json", auth_date: String(auth_date) },
      { user: JSON.stringify({ first_name: "No id" }), auth_date: String(auth_date) },
      { user: JSON.stringify(user) },
      { auth_date: "soon" },
      { auth_date: String(auth_date), chat_type: "village" }
    ]) {
      expect(await verifyInitData({ initData: signedByTheDocs(fields), botToken, now })).toEqual({
        ok: false,
        reason: "malformed"
      })
    }
  })
})

describe("getWebApp", () => {
  it("is undefined where there is no window", () => {
    expect(getWebApp()).toBeUndefined()
  })
})
