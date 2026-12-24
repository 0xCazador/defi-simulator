import { unformat } from "accounting";

/**
 * Parse a typed price whose decimal separator may be "." or ",".
 *
 * A phone's number pad offers only its own region's separator, which need not
 * match the app's language. So the separator is read from the text itself, and
 * `locale` only settles the ambiguous case of one separator followed by
 * exactly three digits ("1,234").
 */
export const parsePriceInput = (text: string, locale?: string): number => {
  const separators: string[] = text.match(/[.,](?=\d|\D*$)/g) ?? [];
  const last = separators[separators.length - 1];
  if (!last) return unformat(text);

  const other = last === "." ? "," : ".";
  const isRepeated = separators.filter((s) => s === last).length > 1;
  if (isRepeated) return unformat(text, other);
  if (separators.includes(other)) return unformat(text, last);

  const [whole, fraction] = text
    .split(last)
    .map((part) => part.replace(/\D/g, ""));
  const looksGrouped = fraction.length === 3 && /^[1-9]\d{0,2}$/.test(whole);
  if (!looksGrouped) return unformat(text, last);

  const localeDecimal = new Intl.NumberFormat(locale || "en")
    .formatToParts(1.5)
    .find((part) => part.type === "decimal")?.value;
  return unformat(text, localeDecimal === last ? last : other);
};

export default parsePriceInput;
