import {
  changeBase,
  DEAD_ZONE,
  MAX_RATE,
  MIN_RATE,
  moveValue,
  priceBounds,
  priceDecimals,
  pullToRate,
  quantityBounds,
} from "../../utils/springControl";

/** Hold the handle at one spot for a while, at 60 frames per second. */
const hold = (
  start: number,
  pull: number,
  seconds: number,
  { reference = start, max = Infinity } = {},
) => {
  let state = { exact: start, shown: start };
  const seen = [start];
  for (let frame = 0; frame < seconds * 60; frame += 1) {
    const speed = pullToRate(pull) * changeBase(state.exact, reference);
    state = moveValue({
      ...state,
      delta: speed / 60,
      granularity: Math.abs(speed) / 8,
      max,
    });
    seen.push(state.shown);
  }
  return { value: state.shown, seen };
};

describe("pullToRate", () => {
  it("does nothing around center", () => {
    expect(pullToRate(0)).toBe(0);
    expect(pullToRate(DEAD_ZONE)).toBe(0);
    expect(pullToRate(-DEAD_ZONE)).toBe(0);
    expect(pullToRate(NaN)).toBe(0);
  });

  it("speeds up with distance, the same in both directions", () => {
    const rates = [0.07, 0.25, 0.5, 0.75, 1].map(pullToRate);
    expect([...rates].sort((a, b) => a - b)).toEqual(rates);
    expect(rates[0]).toBeLessThan(MIN_RATE * 1.2);
    expect(rates[4]).toBeCloseTo(MAX_RATE);
    expect(pullToRate(-0.5)).toBe(-pullToRate(0.5));
    expect(pullToRate(5)).toBeCloseTo(MAX_RATE);
  });
});

describe("holding the handle", () => {
  it("creeps when pulled slightly and races when pulled far", () => {
    expect(hold(3400, 0.1, 1).value).toBeCloseTo(3401, 0);
    expect(hold(3400, 1, 1).value).toBeGreaterThan(10_000);
  });

  it.each([0.1, 0.4, 1, -0.1, -0.4, -1])(
    "never steps against a pull of %p",
    (pull) => {
      const { seen } = hold(1.23456789, pull, 3, { max: 25 });
      seen.slice(1).forEach((value, i) => {
        expect((value - seen[i]) * Math.sign(pull)).toBeGreaterThanOrEqual(0);
      });
    },
  );

  it("reaches exactly zero and can come back", () => {
    expect(hold(100, -1, 5).value).toBe(0);
    expect(hold(0, 0.5, 2, { reference: 100 }).value).toBeGreaterThan(0);
  });

  it("stops at the limit", () => {
    expect(hold(100, 1, 20, { max: 2000 }).value).toBe(2000);
  });

  it("produces values without floating point noise", () => {
    hold(0.1, 0.5, 5).seen.forEach((value) => {
      expect(String(value).length).toBeLessThanOrEqual(8);
    });
  });
});

describe("limits", () => {
  it("lets small and new positions reach $10M", () => {
    expect(quantityBounds(1, 2000)).toEqual({ reference: 1, max: 5000 });
    expect(quantityBounds(0, 2000)).toEqual({ reference: 0.5, max: 5000 });
  });

  it("allows 20x for larger positions, up to $100B", () => {
    expect(quantityBounds(1_000_000, 1).max).toBe(20_000_000);
    expect(quantityBounds(10_000_000_000, 1).max).toBe(100_000_000_000);
  });

  it("never sits below the original quantity", () => {
    expect(quantityBounds(3e11, 1).max).toBe(3e11);
    expect(quantityBounds(1.2345, 0).max).toBe(25);
  });

  it("caps prices at 20x", () => {
    expect(priceBounds(3412.55).max).toBe(69_000);
    expect(priceBounds(0.00001).max).toBeCloseTo(0.0002, 10);
    expect(priceBounds(0).max).toBe(20);
  });
});

describe("priceDecimals", () => {
  it.each([
    [3412.55, 2, 2],
    [150, 0, 0],
    [1, 2, 4],
    [0.9985, 2, 5],
    [0.00001234, 2, 8],
    [0, 2, 2],
  ])("%p with %p currency decimals shows %p", (price, usual, expected) => {
    expect(priceDecimals(price, usual)).toBe(expected);
  });
});
