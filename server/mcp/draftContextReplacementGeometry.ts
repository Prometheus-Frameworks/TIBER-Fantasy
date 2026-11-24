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

// Caller weights are used as given (normalized to sum to 1) or rejected. There is no silent
// fallback to the default split: weights that are non-finite, negative, or sum to zero throw.
function normalizeFlexAllocation(configured?: FlexAllocation): {
  allocation: FlexAllocation;
  source: FlexAllocationSource;
} {
  if (!configured) {
    return { allocation: { ...DEFAULT_FLEX_ALLOCATION }, source: 'forecast_default_35_50_15' };
  }

  const weights = [configured.RB, configured.WR, configured.TE];
  if (weights.some((weight) => !Number.isFinite(weight) || weight < 0)) {
    throw new FlexAllocationValidationError('flexAllocation weights must be finite and non-negative', configured);
  }
  const total = configured.RB + configured.WR + configured.TE;
  if (total <= 0) {
    throw new FlexAllocationValidationError('flexAllocation weights must sum to more than zero', configured);
  }

  return {
    allocation: { RB: configured.RB / total, WR: configured.WR / total, TE: configured.TE / total },
    source: 'caller_supplied_normalized',
  };
}

export function calculateReplacementGeometry(
  teams: number,
  starters: StarterConfig,
  configuredFlexAllocation?: FlexAllocation,
  replacementBuffer = DEFAULT_REPLACEMENT_BUFFER,
) {
  const { allocation: flexAllocation, source: flexAllocationSource } =
    normalizeFlexAllocation(configuredFlexAllocation);
  const flexSlots = teams * starters.FLEX;
  const starterDemand = {
    QB: teams * starters.QB,
    RB: teams * starters.RB + flexSlots * flexAllocation.RB,
    WR: teams * starters.WR + flexSlots * flexAllocation.WR,
    TE: teams * starters.TE + flexSlots * flexAllocation.TE,
  };

  const replacementRank = {
    QB: Math.max(1, Math.ceil(starterDemand.QB * (1 + replacementBuffer))),
    RB: Math.max(1, Math.ceil(starterDemand.RB * (1 + replacementBuffer))),
    WR: Math.max(1, Math.ceil(starterDemand.WR * (1 + replacementBuffer))),
    TE: Math.max(1, Math.ceil(starterDemand.TE * (1 + replacementBuffer))),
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
