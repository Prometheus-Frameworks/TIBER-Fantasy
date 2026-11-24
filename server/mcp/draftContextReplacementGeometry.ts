export type StarterConfig = {
  QB: number;
  RB: number;
  WR: number;
  TE: number;
  FLEX: number;
};

export type FlexAllocation = {
  RB: number;
  WR: number;
  TE: number;
};

export const DEFAULT_REPLACEMENT_BUFFER = 0.1;
export const DEFAULT_FLEX_ALLOCATION = { RB: 0.35, WR: 0.5, TE: 0.15 } as const;

export type FlexAllocationSource = 'caller_supplied_normalized' | 'forecast_default_35_50_15';

export class FlexAllocationValidationError extends Error {
  constructor(
    message: string,
    readonly received: FlexAllocation,
  ) {
    super(message);
    this.name = 'FlexAllocationValidationError';
  }
}

// Fractional inputs (flex weights, buffer) are read as the exact decimal they print as -- the
// value the caller sent in JSON -- and scaled to integers by a power of ten. All rank arithmetic
// then runs on BigInt, with no rounding of the inputs, so 50 * 1.1 lands exactly on 55 and a
// 1/3 : 2/3 split normalizes to exactly 2/3.
const ZERO = BigInt(0);
const ONE = BigInt(1);

// 10^exponent without the ** operator (it lowers to Math.pow at this repo's TS target).
function pow10(exponent: number): bigint {
  return BigInt(`1${'0'.repeat(exponent)}`);
}

type ExactDecimal = { units: bigint; scale: number }; // value = units / 10^scale

function toExactDecimal(value: number): ExactDecimal {
  const match = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(String(value));
  if (!match) throw new RangeError(`not a finite non-negative number: ${value}`);
  const [, whole, fraction = '', exponent = '0'] = match;
  const digits = BigInt(whole + fraction);
  const scale = fraction.length - Number(exponent);
  return scale >= 0 ? { units: digits, scale } : { units: digits * pow10(-scale), scale: 0 };
}

// Express several decimals over one shared power-of-ten denominator.
function toCommonScale(values: number[]): { units: bigint[]; denominator: bigint } {
  const decimals = values.map(toExactDecimal);
  const scale = Math.max(...decimals.map((d) => d.scale));
  return {
    units: decimals.map((d) => d.units * pow10(scale - d.scale)),
    denominator: pow10(scale),
  };
}

// BigInt ratio -> number for reporting: exact whole part plus a float remainder, so an exact
// integer such as 28 is reported as 28, not 27.999999999999996.
function ratioToNumber(numerator: bigint, denominator: bigint): number {
  return Number(numerator / denominator) + Number(numerator % denominator) / Number(denominator);
}

function ceilDiv(numerator: bigint, denominator: bigint): bigint {
  return (numerator + denominator - ONE) / denominator;
}

type FlexWeights = { RB: bigint; WR: bigint; TE: bigint; total: bigint };

// Caller weights are used as given (normalized to sum to 1) or rejected. There is no silent
// fallback to the default split: weights that are non-finite, negative, or sum to zero throw.
function resolveFlexWeights(configured?: FlexAllocation): { weights: FlexWeights; source: FlexAllocationSource } {
  const source: FlexAllocationSource = configured ? 'caller_supplied_normalized' : 'forecast_default_35_50_15';
  const raw = configured ?? DEFAULT_FLEX_ALLOCATION;

  if (configured && [configured.RB, configured.WR, configured.TE].some((w) => !Number.isFinite(w) || w < 0)) {
    throw new FlexAllocationValidationError('flexAllocation weights must be finite and non-negative', configured);
  }
  // Only the ratio between weights matters, so the shared denominator can be dropped.
  const {
    units: [RB, WR, TE],
  } = toCommonScale([raw.RB, raw.WR, raw.TE]);
  const total = RB + WR + TE;
  if (configured && total <= ZERO) {
    throw new FlexAllocationValidationError('flexAllocation weights must sum to more than zero', configured);
  }

  return { weights: { RB, WR, TE, total }, source };
}

export function calculateReplacementGeometry(
  teams: number,
  starters: StarterConfig,
  configuredFlexAllocation?: FlexAllocation,
  replacementBuffer = DEFAULT_REPLACEMENT_BUFFER,
) {
  const { weights, source: flexAllocationSource } = resolveFlexWeights(configuredFlexAllocation);
  const flexSlots = teams * starters.FLEX;
  const {
    units: [bufferUnits],
    denominator: bufferDenominator,
  } = toCommonScale([replacementBuffer]);
  const bufferFactorNumerator = bufferDenominator + bufferUnits;

  // Demand for a position is numerator / weights.total (exact rational until reported).
  const demandNumerator = (perTeam: number, flexWeight: bigint) =>
    BigInt(teams * perTeam) * weights.total + BigInt(flexSlots) * flexWeight;
  const numerators = {
    QB: demandNumerator(starters.QB, ZERO),
    RB: demandNumerator(starters.RB, weights.RB),
    WR: demandNumerator(starters.WR, weights.WR),
    TE: demandNumerator(starters.TE, weights.TE),
  };
  const toDemand = (numerator: bigint) => ratioToNumber(numerator, weights.total);
  // A position with zero starter demand has no replacement level in this league: null, not rank 1.
  const toRank = (numerator: bigint): number | null =>
    numerator === ZERO ? null : Number(ceilDiv(numerator * bufferFactorNumerator, weights.total * bufferDenominator));

  const flexAllocation: FlexAllocation = {
    RB: ratioToNumber(weights.RB, weights.total),
    WR: ratioToNumber(weights.WR, weights.total),
    TE: ratioToNumber(weights.TE, weights.total),
  };
  const starterDemand = {
    QB: toDemand(numerators.QB),
    RB: toDemand(numerators.RB),
    WR: toDemand(numerators.WR),
    TE: toDemand(numerators.TE),
  };
  const replacementRank = {
    QB: toRank(numerators.QB),
    RB: toRank(numerators.RB),
    WR: toRank(numerators.WR),
    TE: toRank(numerators.TE),
  };

  return {
    flexAllocation,
    flexAllocationSource,
    flexSlots,
    starterDemand,
    replacementBuffer,
    replacementRank,
  };
}
