// AUTO-GENERATED from specs/position-size.yaml
// Do not edit by hand. Run: npm run generate
// spec sha256: ef91d20d7241

import { RuleViolation, clamp } from "../runtime";

export interface PositionSizeInputs {
  accountEquity: number;
  riskFraction: number;
  entryPrice: number;
  stopPrice: number;
}

export interface PositionSizeConfig {
  maxPositionUnits: number;
  lotSize: number;
}

/** Units to buy when a signal fires. */
export abstract class PositionSizeRuleBase {
  constructor(protected readonly config: PositionSizeConfig) {}

  /** Extension point declared in the spec. Override it in a hand written subclass. */
  protected roundToLot(value: number, step: number): number {
    return Math.floor(value / step) * step;
  }

  execute(input: PositionSizeInputs): number {
    const riskPerUnit = input.entryPrice - input.stopPrice;
    if (!(riskPerUnit > 0)) {
      throw new RuleViolation(
        "PositionSize",
        "riskPerUnit must be greater than zero",
      );
    }

    const riskAmount = input.accountEquity * input.riskFraction;
    const rawUnits = riskAmount / riskPerUnit;
    const clampedUnits = clamp(rawUnits, 0, this.config.maxPositionUnits);
    const units = this.roundToLot(clampedUnits, this.config.lotSize);
    return units;
  }
}
