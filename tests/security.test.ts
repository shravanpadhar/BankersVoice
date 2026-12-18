import twilio from "twilio";
import { describe, expect, it } from "vitest";
import { isAllowedDialNumber, passcodeMatches } from "@/lib/security/passcode";
import { consumeCall, hashIp } from "@/lib/security/rateLimit";
import { signToken, verifyToken } from "@/lib/security/sessionToken";
import { validateSignature } from "@/lib/twilio/signature";
import { memStore } from "./helpers";

describe("Phase 8: abuse limits", () => {
  it("refuses the 4th voice call from the same IP in a day", async () => {
    const store = memStore();
    const ip = hashIp("203.0.113.7", "salt");
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await consumeCall(store, ip, 3, 30));
    expect(results.map((r) => r.ok)).toEqual([true, true, true, false]);
    expect(results[3]).toMatchObject({ ok: false, reason: "per_ip" });
    expect((await consumeCall(store, hashIp("198.51.100.2", "salt"), 3, 30)).ok).toBe(true);
  });

  it("enforces the global daily limit", async () => {
    const store = memStore();
    expect((await consumeCall(store, "a", 3, 2)).ok).toBe(true);
    expect((await consumeCall(store, "b", 3, 2)).ok).toBe(true);
    expect(await consumeCall(store, "c", 3, 2)).toMatchObject({ ok: false, reason: "global" });
  });

  it("refuses dialing a non-allowlisted number", () => {
    const allow = ["+919812345678"];
    expect(isAllowedDialNumber("+91 98123 45678", allow)).toBe(true);
    expect(isAllowedDialNumber("+919800000000", allow)).toBe(false);
    expect(isAllowedDialNumber("9812345678", allow)).toBe(false);
  });

  it("rejects a forged Twilio webhook signature", () => {
    const token = "test_auth_token";
    const url = "https://bankersvoice.example/api/twiml/voice";
    const params = { CallSid: "CA123", From: "client:web" };
    const good = twilio.getExpectedTwilioSignature(token, url, params);
    expect(validateSignature(token, good, url, params)).toBe(true);
    expect(validateSignature(token, "forged-signature", url, params)).toBe(false);
    expect(validateSignature(token, good, url, { ...params, CallSid: "CA999" })).toBe(false);
    expect(validateSignature(token, null, url, params)).toBe(false);
  });

  it("compares the admin passcode in constant time", () => {
    expect(passcodeMatches("open sesame", "open sesame")).toBe(true);
    expect(passcodeMatches("open", "open sesame")).toBe(false);
    expect(passcodeMatches("x", undefined)).toBe(false);
  });
});

describe("signed session tokens", () => {
  it("verifies, expires and rejects tampering", () => {
    const t = signToken({ sid: "s1" }, "secret", 300, 1_000_000);
    expect(verifyToken(t, "secret", 1_000_000)?.sid).toBe("s1");
    expect(verifyToken(t, "secret", 1_000_000 + 301_000)).toBeNull();
    expect(verifyToken(t, "other", 1_000_000)).toBeNull();
    const [body, sig] = t.split(".");
    const forged = Buffer.from(JSON.stringify({ sid: "s2", exp: 9e9 })).toString("base64url");
    expect(verifyToken(`${forged}.${sig}`, "secret")).toBeNull();
    expect(verifyToken(body, "secret")).toBeNull();
  });
});
