/** Tiny runtime the generated code leans on. Hand written, stable. */

export class RuleViolation extends Error {
  constructor(
    readonly rule: string,
    message: string,
  ) {
    super(`[${rule}] ${message}`);
    this.name = "RuleViolation";
  }
}

/** Built in vocabulary available to specs. */
export function clamp(value: number, lo: number, hi: number): number {
  return Math.min(Math.max(value, lo), hi);
}
