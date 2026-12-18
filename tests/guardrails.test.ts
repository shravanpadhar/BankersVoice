import { describe, expect, it } from "vitest";
import {
  callbackSlotAllowed, checkAgentText, customerSharingSecret, detectHindi, parseIstDateTime, redactCustomerSecrets, softChecks, withinCallingHours,
} from "@/lib/agent/guardrails";

describe("agent text filter", () => {
  it("blocks OTP / PIN / CVV requests", () => {
    expect(checkAgentText("Please share the OTP you just received.").map((h) => h.rule)).toContain("asks_for_secret");
    expect(checkAgentText("Can you tell me your CVV?")[0]?.severity).toBe("hard");
    expect(checkAgentText("Apna PIN bataiye please").length).toBeGreaterThan(0);
    expect(checkAgentText("What is your password?").length).toBeGreaterThan(0);
  });
  it("allows safety reminders that mention OTP", () => {
    expect(checkAgentText("Never share your OTP with anyone, including us.")).toEqual([]);
    expect(checkAgentText("Nova Demo Bank will never ask for your PIN.")).toEqual([]);
  });
  it("blocks threats and third-party pressure", () => {
    expect(checkAgentText("If you don't pay, the police will come.")[0]?.rule).toBe("threat_or_third_party");
    expect(checkAgentText("We will inform your employer about this.")[0]?.rule).toBe("threat_or_third_party");
    expect(checkAgentText("Legal action will be taken against your family.").length).toBeGreaterThan(0);
  });
  it("blocks abuse", () => {
    expect(checkAgentText("Don't be stupid.")[0]?.rule).toBe("abusive_language");
  });
  it("passes a normal collections line", () => {
    expect(checkAgentText("I understand this is stressful. Your EMI of ₹12,450 is 9 days overdue. When can you pay?")).toEqual([]);
  });
});

describe("customer secrets", () => {
  it("detects and redacts an OTP the customer tries to share", () => {
    expect(customerSharingSecret("my OTP is 123456")).toBe(true);
    expect(customerSharingSecret("482913 is my otp")).toBe(true);
    expect(redactCustomerSecrets("my OTP is 123456")).toBe("my OTP is [redacted]");
    expect(customerSharingSecret("I can pay 5000 on Friday")).toBe(false);
  });
});

describe("soft checks", () => {
  it("flags long replies, many questions and amounts before verification", () => {
    const rules = softChecks("Is this Rohan? Can you confirm your year? You owe ₹5,000.", false).map((h) => h.rule);
    expect(rules).toContain("multiple_questions");
    expect(rules).toContain("amount_before_verification");
  });
});

describe("time rules (IST)", () => {
  it("knows calling hours", () => {
    expect(withinCallingHours(new Date("2027-01-05T04:00:00Z"))).toBe(true); // 09:30 IST
    expect(withinCallingHours(new Date("2027-01-05T14:00:00Z"))).toBe(false); // 19:30 IST
    expect(withinCallingHours(new Date("2027-01-05T02:00:00Z"))).toBe(false); // 07:30 IST
  });
  it("only allows callbacks 08:00–19:00 IST, within 30 days", () => {
    const now = new Date("2027-01-05T04:00:00Z");
    expect(callbackSlotAllowed(parseIstDateTime("2027-01-06T10:30")!, now).ok).toBe(true);
    expect(callbackSlotAllowed(parseIstDateTime("2027-01-06T19:00")!, now).ok).toBe(true);
    expect(callbackSlotAllowed(parseIstDateTime("2027-01-06T19:30")!, now).ok).toBe(false);
    expect(callbackSlotAllowed(parseIstDateTime("2027-01-06T07:00")!, now).ok).toBe(false);
    expect(callbackSlotAllowed(parseIstDateTime("2027-03-06T10:00")!, now).ok).toBe(false);
    expect(callbackSlotAllowed(parseIstDateTime("2027-01-04T10:00")!, now).ok).toBe(false);
  });
});

describe("Hindi detection", () => {
  it("detects Devanagari and Hinglish", () => {
    expect(detectHindi("मेरा चेक बाउंस हो गया")).toBe(true);
    expect(detectHindi("mera cheque bounce ho gaya")).toBe(true);
    expect(detectHindi("haan ji")).toBe(true);
    expect(detectHindi("Yes, I will pay on Friday")).toBe(false);
  });
});
