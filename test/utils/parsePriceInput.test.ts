import { parsePriceInput } from "../../utils/parsePriceInput";

describe("parsePriceInput", () => {
  it.each([
    ["$7.66", "en", 7.66],
    ["7,66", "en", 7.66], // comma-only number pad, English UI
    ["7.66", "de", 7.66],
    ["7,66 €", "de", 7.66],
    ["$1,234.56", "en", 1234.56],
    ["1.234,56 €", "de", 1234.56],
    ["1,234", "en", 1234],
    ["1,234", "de", 1.234],
    ["1.234", "en", 1.234],
    ["1.234", "de", 1234],
    ["0,123", "en", 0.123],
    ["1,234,567", "en", 1234567],
    ["1.234.567", "de", 1234567],
    ["$1,234,567.89", "en", 1234567.89],
    ["12.", "en", 12],
    ["1234", "en", 1234],
    ["", "en", 0],
  ])("parses %s in %s", (text, locale, expected) => {
    expect(parsePriceInput(text, locale)).toBe(expected);
  });
});
