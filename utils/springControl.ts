/**
 * Maths behind the spring-loaded quantity/price control: how far the handle is
 * pulled sets how fast the value moves, and the limits stop it running away.
 */

/** Share of the travel around center that does nothing. */
export const DEAD_ZONE = 0.06;
/** Slowest and fastest change, as a fraction of the value per second. */
export const MIN_RATE = 0.0002;
export const MAX_RATE = 1.5;

/** A pull can reach this many times the original value... */
const MAX_MULTIPLE = 20;
/** ...or this much money for quantities, so small positions can still grow. */
const QUANTITY_FLOOR_USD = 10_000_000;
/** Ceiling on quantities, unless the position is already larger. */
const QUANTITY_CEILING_USD = 100_000_000_000;
/** Notional starting size for assets that have no original quantity. */
const NEW_ASSET_USD = 1_000;

/** Speed near zero is based on this share of the reference value. */
const NEAR_ZERO_SHARE = 0.05;

export const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

/** Signed relative rate for a pull of -1 (full left) to 1 (full right). */
export const pullToRate = (pull: number): number => {
  const distance = Math.min(Math.abs(pull), 1);
  if (!(distance > DEAD_ZONE)) return 0;
  const progress = (distance - DEAD_ZONE) / (1 - DEAD_ZONE);
  return Math.sign(pull) * MIN_RATE * (MAX_RATE / MIN_RATE) ** progress;
};

/**
 * The size that changes are proportional to. Purely proportional change could
 * never reach zero, or leave it, so it bottoms out at a share of the reference.
 */
export const changeBase = (value: number, reference: number): number =>
  Math.max(Math.abs(value), Math.abs(reference) * NEAR_ZERO_SHARE) || 1;

const roundToDecimals = (value: number, decimals: number): number => {
  if (decimals >= 0) return Number(value.toFixed(Math.min(decimals, 18)));
  const unit = 10 ** -decimals;
  return Math.round(value / unit) * unit;
};

type MoveOptions = {
  /** Unrounded position; carries progress too small to show yet. */
  exact: number;
  /** Value currently shown. */
  shown: number;
  /** Signed amount to move by. */
  delta: number;
  /** Change size that sets the rounding: small changes keep fine digits. */
  granularity: number;
  max: number;
  maxDecimals?: number;
};

/** Move a value, rounding it to digits that suit how fast it is changing. */
export const moveValue = ({
  exact,
  shown,
  delta,
  granularity,
  max,
  maxDecimals = 18,
}: MoveOptions): { exact: number; shown: number } => {
  const next = clamp(exact + delta, 0, max);
  if (next === 0 || next === max) return { exact: next, shown: next };

  const decimals = Math.min(-Math.floor(Math.log10(granularity)), maxDecimals);
  const rounded = clamp(roundToDecimals(next, decimals), 0, max);
  // Rounding must never make the value step against the pull.
  const isForward = (rounded - shown) * delta > 0;
  return { exact: next, shown: isForward ? rounded : shown };
};

/** Round a limit up to two significant digits, so it reads as a limit. */
const tidyLimit = (value: number): number => {
  if (!(value > 0) || !Number.isFinite(value)) return 0;
  const decimals = 1 - Math.floor(Math.log10(value));
  const rounded = roundToDecimals(value, decimals);
  return rounded >= value
    ? rounded
    : roundToDecimals(rounded + 10 ** -decimals, decimals);
};

/** Speed reference and upper limit for a quantity, given its USD price. */
export const quantityBounds = (originalQuantity: number, priceUsd: number) => {
  if (!(priceUsd > 0)) {
    const reference = originalQuantity || 1;
    return { reference, max: tidyLimit(reference * MAX_MULTIPLE) };
  }
  const limit = Math.min(
    Math.max(originalQuantity * MAX_MULTIPLE, QUANTITY_FLOOR_USD / priceUsd),
    QUANTITY_CEILING_USD / priceUsd,
  );
  return {
    reference: originalQuantity || NEW_ASSET_USD / priceUsd,
    max: tidyLimit(Math.max(limit, originalQuantity)),
  };
};

/** Speed reference and upper limit for a price, in any currency. */
export const priceBounds = (referencePrice: number) => {
  const reference = referencePrice || 1;
  return { reference, max: tidyLimit(reference * MAX_MULTIPLE) };
};

/**
 * Decimals to show for a price. Below 10, a currency's usual two hide changes
 * that matter (a stablecoin slipping to 0.9985), so keep five digits.
 */
export const priceDecimals = (
  price: number,
  currencyDecimals: number,
): number => {
  if (!(price > 0) || price >= 10) return currencyDecimals;
  return clamp(4 - Math.floor(Math.log10(price)), currencyDecimals, 8);
};
