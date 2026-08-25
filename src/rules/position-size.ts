// Hand written. The generator has no code path that writes to this file.
import { PositionSizeRuleBase } from "../generated/position-size.generated";

export class PositionSizeRule extends PositionSizeRuleBase {
  /**
   * Venue quirk: a partial lot rounds up instead of down to zero.
   * Not a rule worth teaching the generator, so it lives here.
   */
  protected override roundToLot(value: number, step: number): number {
    const floored = Math.floor(value / step) * step;
    return floored === 0 && value >= step / 2 ? step : floored;
  }
}
