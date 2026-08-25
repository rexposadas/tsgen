import { describe, it, expect } from "vitest";
import { PositionSizeRule } from "../src/rules/position-size";
import { PositionSizeRuleBase } from "../src/generated/position-size.generated";
import { RuleViolation } from "../src/runtime";

/** Uses the generated default rounding, no hand written override. */
class PlainRule extends PositionSizeRuleBase {}

const config = { maxPositionUnits: 500, lotSize: 10 };

describe("PositionSize", () => {
  const input = {
    accountEquity: 100_000,
    riskFraction: 0.01,
    entryPrice: 50,
    stopPrice: 45,
  };

  it("computes size from the spec math", () => {
    // risk 1000, risk per unit 5, raw 200 units
    expect(new PlainRule(config).execute(input)).toBe(200);
  });

  it("clamps to the configured maximum", () => {
    expect(
      new PlainRule(config).execute({ ...input, riskFraction: 0.5 }),
    ).toBe(500);
  });

  it("enforces the guard from the spec", () => {
    expect(() =>
      new PlainRule(config).execute({ ...input, stopPrice: 60 }),
    ).toThrow(RuleViolation);
  });

  it("uses the hand written override where they differ", () => {
    const small = { ...input, riskFraction: 0.0004 }; // raw 8 units, lot 10
    expect(new PlainRule(config).execute(small)).toBe(0); // generated: rounds down
    expect(new PositionSizeRule(config).execute(small)).toBe(10); // hand written: rounds up
  });
});
