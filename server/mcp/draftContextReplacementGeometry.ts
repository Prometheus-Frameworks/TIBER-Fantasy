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

// Fractional inputs (flex weights, buffer) are quantized to parts-per-million and all rank
// arithmetic runs on BigInt, so whole-number demand such as 50 * 1.1 lands exactly on 55
// instead of 55.00000000000001 -> 56.
const PPM = BigInt(1_000_000);
const ZERO = BigInt(0);
const ONE = BigInt(1);

function toPpm(value: number): bigint {
  return BigInt(Math.round(value * 1_000_000));
}

function ceilDiv(numerator: bigint, denominator: bigint): bigint {
  return (numerator + denominator - ONE) / denominator;
}

type FlexWeightsPpm = { RB: bigint; WR: bigint; TE: bigint; total: bigint };

// Caller weights are used as given (normalized to sum to 1) or rejected. There is no silent
// fallback to the default split: weights that are non-finite, negative, or sum to zero throw.
function resolveFlexWeights(configured?: FlexAllocation): { weights: FlexWeightsPpm; source: FlexAllocationSource } {
  const source: FlexAllocationSource = configured ? 'caller_supplied_normalized' : 'forecast_default_35_50_15';
  const raw = configured ?? DEFAULT_FLEX_ALLOCATION;

  if (configured && [configured.RB, configured.WR, configured.TE].some((w) => !Number.isFinite(w) || w < 0)) {
    throw new FlexAllocationValidationError('flexAllocation weights must be finite and non-negative', configured);
  }
  const RB = toPpm(raw.RB);
  const WR = toPpm(raw.WR);
  const TE = toPpm(raw.TE);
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
  const bufferFactorPpm = PPM + toPpm(replacementBuffer);

  // Demand for a position is numerator / weights.total (exact rational until reported).
  const demandNumerator = (perTeam: number, flexWeight: bigint) =>
    BigInt(teams * perTeam) * weights.total + BigInt(flexSlots) * flexWeight;
  const numerators = {
    QB: demandNumerator(starters.QB, ZERO),
    RB: demandNumerator(starters.RB, weights.RB),
    WR: demandNumerator(starters.WR, weights.WR),
    TE: demandNumerator(starters.TE, weights.TE),
  };
  const toDemand = (numerator: bigint) => Number(numerator) / Number(weights.total);
  // A position with zero starter demand has no replacement level in this league: null, not rank 1.
  const toRank = (numerator: bigint): number | null =>
    numerator === ZERO ? null : Number(ceilDiv(numerator * bufferFactorPpm, weights.total * PPM));

  const flexAllocation: FlexAllocation = {
    RB: Number(weights.RB) / Number(weights.total),
    WR: Number(weights.WR) / Number(weights.total),
    TE: Number(weights.TE) / Number(weights.total),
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
