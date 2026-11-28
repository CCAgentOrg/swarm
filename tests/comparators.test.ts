import { describe, it, expect } from "vitest";
import { compare } from "../src/core/comparators";

describe("comparators", () => {
  it("exact: strict JSON equality", () => {
    expect(compare("exact", "hdfc", "hdfc")).toBe(true);
    expect(compare("exact", { a: 1 }, { a: 1 })).toBe(true);
    expect(compare("exact", { a: 1 }, { a: 2 })).toBe(false);
    expect(compare("exact", "1800", "1800 ")).toBe(false);
    expect(compare("exact", null, null)).toBe(true);
    expect(compare("exact", "x", null)).toBe(false);
  });

  it("normalized: punctuation/case/spacing tolerant (phone numbers, SMS)", () => {
    expect(compare("normalized", "1800-258-3838", "18002583838")).toBe(true);
    expect(compare("normalized", " 1800 258 3838 ", "1800-258-3838")).toBe(true);
    expect(compare("normalized", "Block@Bank.Example", "blockatbankexample".replace("at", "@"))).toBe(true);
    expect(compare("normalized", "SMS BLOCK 1234 to 567676", "sms block 1234 to 567676")).toBe(true);
    expect(compare("normalized", "1800-111", "1800-222")).toBe(false);
    expect(compare("normalized", "", "1800")).toBe(false);
  });

  it("url-origin: same origin+path regardless of query, scheme case, trailing slash", () => {
    expect(
      compare("url-origin", "https://www.bank.example/cards/block", "https://bank.example/cards/block"),
    ).toBe(true);
    expect(
      compare("url-origin", "https://bank.example/cards/block/", "https://bank.example/cards/block"),
    ).toBe(true);
    expect(
      compare(
        "url-origin",
        "https://bank.example/cards/block?ref=faq",
        "https://bank.example/cards/block",
      ),
    ).toBe(true);
    expect(
      compare("url-origin", "https://bank.example/other/page", "https://bank.example/cards/block"),
    ).toBe(false);
    expect(compare("url-origin", "not a url", "also not")).toBe(false); // non-URLs: normalized compare
    expect(compare("url-origin", "Bank FAQ page", "bank faq page")).toBe(true); // normalized equal
  });

  it("any: never disagrees (free text)", () => {
    expect(compare("any", "one wording", "a completely different wording")).toBe(true);
  });
});
