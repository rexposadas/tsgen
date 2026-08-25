import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { generateFromSpec } from "../tools/generate";

const SPEC = "specs/position-size.yaml";
const OUT = "src/generated/position-size.generated.ts";

describe("the generator", () => {
  it("produces identical bytes on every run", async () => {
    const a = await generateFromSpec(SPEC);
    const b = await generateFromSpec(SPEC);
    const c = await generateFromSpec(SPEC);
    expect(b).toBe(a);
    expect(c).toBe(a);
  });

  it("matches the committed file, so drift fails the build", async () => {
    const fresh = await generateFromSpec(SPEC);
    const committed = readFileSync(OUT, "utf8");
    expect(fresh).toBe(committed);
  });

  it("rejects a spec that references an unknown name", async () => {
    await expect(generateFromSpec("test/fixtures/bad-name.yaml")).rejects.toThrow(
      /unknown name "notAThing"/,
    );
  });

  it("rejects a spec that calls something undeclared", async () => {
    await expect(generateFromSpec("test/fixtures/bad-call.yaml")).rejects.toThrow(
      /not a builtin or a declared extension point/,
    );
  });
});
