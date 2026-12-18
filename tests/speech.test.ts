import { describe, expect, it } from "vitest";
import { dateToWords, inrToWords, normaliseForSpeech, numberToIndianWords, SpeechChunker } from "@/lib/agent/speech";

describe("Indian number words", () => {
  it("uses lakh and crore", () => {
    expect(inrToWords(125000)).toBe("one lakh twenty-five thousand rupees");
    expect(inrToWords(12500000)).toBe("one crore twenty-five lakh rupees");
    expect(numberToIndianWords(12450)).toBe("twelve thousand four hundred fifty");
    expect(numberToIndianWords(100000)).toBe("one lakh");
    expect(inrToWords(1)).toBe("one rupee");
    expect(inrToWords(590.5)).toBe("five hundred ninety rupees and fifty paise");
  });
  it("speaks dates as ordinals", () => {
    expect(dateToWords("2027-01-05")).toBe("the fifth of January");
    expect(dateToWords("2027-03-21")).toBe("the twenty-first of March");
    expect(dateToWords("2027-12-30")).toBe("the thirtieth of December");
    expect(dateToWords("2027-02-12")).toBe("the twelfth of February");
  });
});

describe("normaliseForSpeech", () => {
  it("converts ₹ amounts, dates and account refs", () => {
    const out = normaliseForSpeech("Your EMI of ₹1,25,000 is due on 2027-01-05 for account ending 4321.");
    expect(out).toBe("Your EMI of one lakh twenty-five thousand rupees is due on the fifth of January for account ending in four three two one.");
  });
  it("handles Rs. and masked accounts", () => {
    expect(normaliseForSpeech("Pay Rs. 590 now, a/c XXXX9876")).toContain("five hundred ninety rupees");
    expect(normaliseForSpeech("card XXXX9876")).toContain("ending in nine eight seven six");
  });
  it("strips markdown and emojis", () => {
    expect(normaliseForSpeech("- **Hello** 😊 [link](http://x)")).toBe("Hello link");
  });
  it("spells EMI when the voice needs it", () => {
    expect(normaliseForSpeech("Your EMI is due", { spellEmi: true })).toBe("Your E M I is due");
  });
  it("keeps digits in Hindi mode", () => {
    expect(normaliseForSpeech("₹5000 dena hoga", { hindiMode: true })).toBe("5000 dena hoga");
  });
});

describe("SpeechChunker", () => {
  it("flushes on punctuation but not inside Indian-format numbers or after Rs.", () => {
    const c = new SpeechChunker();
    const out = [...c.push("Your due is Rs. 1,"), ...c.push("25,000. Can you "), ...c.push("pay today?")];
    expect(out).toEqual(["Your due is Rs. 1,25,000."]);
    expect(c.flush().trim()).toBe("Can you pay today?");
  });
  it("flushes long runs every ~8 words", () => {
    const c = new SpeechChunker(8);
    const out = c.push("one two three four five six seven eight nine ten ");
    expect(out.length).toBe(1);
  });
});
