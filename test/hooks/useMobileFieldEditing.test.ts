import { getRevealDelta } from "../../hooks/useMobileFieldEditing";

describe("getRevealDelta", () => {
  const visible = { top: 70, bottom: 400 };

  it("doesn't scroll when the field is fully visible", () => {
    expect(getRevealDelta({ top: 100, bottom: 200 }, visible)).toBe(0);
  });

  it("scrolls up to a field hidden behind the pinned summary", () => {
    expect(getRevealDelta({ top: 20, bottom: 120 }, visible)).toBe(-50);
  });

  it("scrolls down to a field hidden behind the keyboard", () => {
    expect(getRevealDelta({ top: 380, bottom: 480 }, visible)).toBe(80);
  });

  it("keeps the label and input in view when the field can't fit", () => {
    expect(getRevealDelta({ top: 90, bottom: 600 }, visible)).toBe(20);
  });
});
