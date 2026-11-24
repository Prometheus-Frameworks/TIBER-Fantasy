import {
  calculateReplacementGeometry,
  FlexAllocationValidationError,
} from '../draftContextReplacementGeometry';

describe('draft-context replacement geometry', () => {
  test('matches the Forecast v0 geometry for a 10-team 1/2/2/1 + 2 FLEX league', () => {
    const result = calculateReplacementGeometry(10, {
      QB: 1,
      RB: 2,
      WR: 2,
      TE: 1,
      FLEX: 2,
    });

    expect(result.flexSlots).toBe(20);
    expect(result.flexAllocation).toEqual({ RB: 0.35, WR: 0.5, TE: 0.15 });
    expect(result.starterDemand).toEqual({ QB: 10, RB: 27, WR: 30, TE: 13 });
    expect(result.replacementBuffer).toBe(0.1);
    expect(result.replacementRank).toEqual({ QB: 11, RB: 30, WR: 33, TE: 15 });
  });

  test('normalizes a caller-supplied flex allocation before calculating demand', () => {
    const result = calculateReplacementGeometry(
      10,
      { QB: 1, RB: 2, WR: 2, TE: 1, FLEX: 1 },
      { RB: 0.25, WR: 0.25, TE: 0 },
    );

    expect(result.flexAllocation).toEqual({ RB: 0.5, WR: 0.5, TE: 0 });
    expect(result.starterDemand).toEqual({ QB: 10, RB: 25, WR: 25, TE: 10 });
    expect(result.replacementRank).toEqual({ QB: 11, RB: 28, WR: 28, TE: 11 });
  });

  test.each([
    ['sum to zero', { RB: 0, WR: 0, TE: 0 }],
    ['contain a negative weight', { RB: -0.5, WR: 1, TE: 0.5 }],
    ['contain a non-finite weight', { RB: Number.NaN, WR: 0.5, TE: 0.5 }],
  ])('rejects caller flex weights that %s instead of falling back to the default', (_label, weights) => {
    expect(() =>
      calculateReplacementGeometry(10, { QB: 1, RB: 2, WR: 2, TE: 1, FLEX: 2 }, weights),
    ).toThrow(FlexAllocationValidationError);
  });

  test('labels the allocation source from the weights actually used', () => {
    const defaulted = calculateReplacementGeometry(10, { QB: 1, RB: 2, WR: 2, TE: 1, FLEX: 2 });
    expect(defaulted.flexAllocationSource).toBe('forecast_default_35_50_15');

    const supplied = calculateReplacementGeometry(
      10,
      { QB: 1, RB: 2, WR: 2, TE: 1, FLEX: 2 },
      { RB: 1, WR: 1, TE: 0 },
    );
    expect(supplied.flexAllocationSource).toBe('caller_supplied_normalized');
    expect(supplied.flexAllocation).toEqual({ RB: 0.5, WR: 0.5, TE: 0 });
  });

  test.each([
    // WR demand = 10 * WR + 20 flex slots * 0.5 default WR share.
    [4, 50, 55],
    [8, 90, 99],
    [9, 100, 110],
  ])('WR:%i gives demand %i and replacement rank exactly %i (no float overshoot)', (wr, demand, rank) => {
    const result = calculateReplacementGeometry(10, { QB: 1, RB: 2, WR: wr, TE: 1, FLEX: 2 });
    expect(result.starterDemand.WR).toBe(demand);
    expect(result.replacementRank.WR).toBe(rank);
  });

  test('still rounds a fractional buffered demand up to the next whole rank', () => {
    const result = calculateReplacementGeometry(10, { QB: 1, RB: 2, WR: 2, TE: 1, FLEX: 2 });
    // RB demand 27 * 1.1 = 29.7 -> 30; TE demand 13 * 1.1 = 14.3 -> 15.
    expect(result.replacementRank.RB).toBe(30);
    expect(result.replacementRank.TE).toBe(15);
  });

  test('reports a null replacement rank, not 1, for a position with zero starter demand', () => {
    const result = calculateReplacementGeometry(
      10,
      { QB: 0, RB: 2, WR: 2, TE: 0, FLEX: 2 },
      { RB: 0.5, WR: 0.5, TE: 0 },
    );

    expect(result.starterDemand.QB).toBe(0);
    expect(result.starterDemand.TE).toBe(0);
    expect(result.replacementRank.QB).toBeNull();
    expect(result.replacementRank.TE).toBeNull();
    expect(result.replacementRank.RB).toBe(33);
  });

  test('does not perturb repeating-fraction flex weights before the rank ceiling (Codex #440 r1)', () => {
    // 12 teams, WR:2, FLEX:1, WR share exactly 2/3 -> demand 24 + 12 * 2/3 = 32, buffer 0 -> rank 32.
    const result = calculateReplacementGeometry(
      12,
      { QB: 1, RB: 2, WR: 2, TE: 1, FLEX: 1 },
      { RB: 1 / 3, WR: 2 / 3, TE: 0 },
      0,
    );
    expect(result.starterDemand.WR).toBe(32);
    expect(result.replacementRank.WR).toBe(32);
    expect(result.starterDemand.RB).toBe(28);
    expect(result.replacementRank.RB).toBe(28);
  });

  test('keeps decimal caller weights exact at an integer demand boundary', () => {
    // 10 teams, WR:2, FLEX:2, caller WR share 0.5 -> demand 30; buffer 0 -> rank 30, buffer 0.1 -> 33.
    const weights = { RB: 0.35, WR: 0.5, TE: 0.15 };
    const starters = { QB: 1, RB: 2, WR: 2, TE: 1, FLEX: 2 };
    expect(calculateReplacementGeometry(10, starters, weights, 0).replacementRank.WR).toBe(30);
    expect(calculateReplacementGeometry(10, starters, weights, 0.1).replacementRank.WR).toBe(33);
    expect(calculateReplacementGeometry(10, starters, weights, 0).replacementRank.RB).toBe(27);
  });
});
