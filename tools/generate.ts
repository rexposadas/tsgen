/**
 * A deterministic generator.
 *
 * Reads a rule spec, checks every name it mentions, and writes TypeScript.
 * No AI, no network, no clock, no randomness. Same spec in, same bytes out.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { parse } from "yaml";
import { format } from "prettier";

// ---------------------------------------------------------------- spec shape

type Spec = {
  rule: string;
  description?: string;
  inputs: Record<string, string>;
  config: Record<string, string>;
  compute: Array<Record<string, string>>;
  require?: Array<{ expr: string; message: string }>;
  extensionPoints?: string[];
  output: string;
};

/** Functions a spec may call without declaring them. */
const BUILTINS = new Set(["clamp", "min", "max", "floor", "abs"]);

function check(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(`spec error: ${msg}`);
}

function validate(spec: Spec): void {
  check(spec.rule, "missing `rule`");
  check(spec.inputs, "missing `inputs`");
  check(Array.isArray(spec.compute), "`compute` must be a list, order matters");
  check(spec.output, "missing `output`");

  const computed = spec.compute.map((step) => Object.keys(step)[0]);
  check(
    computed.includes(spec.output),
    `output "${spec.output}" is never computed`,
  );
}

// ----------------------------------------------------------- expressions

const ALLOWED = /^[A-Za-z0-9_+\-*/()., <>=!]*$/;
const IDENT = /([A-Za-z_][A-Za-z0-9_]*)(\s*\()?/g;

/**
 * Rewrites one expression into TypeScript, and fails on anything it does not
 * recognise. This is the whole "restricted vocabulary" idea: a spec can only
 * say things the generator can check.
 */
function compileExpr(
  expr: string,
  spec: Spec,
  inScope: Set<string>,
  where: string,
): string {
  check(ALLOWED.test(expr), `unsupported characters in ${where}: "${expr}"`);

  const extensions = new Set(spec.extensionPoints ?? []);

  return expr.replace(IDENT, (match, name: string, call?: string) => {
    if (call) {
      // A function call.
      if (BUILTINS.has(name)) return match;
      if (extensions.has(name)) return `this.${name}${call}`;
      throw new Error(
        `spec error: ${where} calls "${name}", which is not a builtin ` +
          `or a declared extension point`,
      );
    }
    // A value.
    if (inScope.has(name)) return name;
    if (name in spec.inputs) return `input.${name}`;
    if (name in spec.config) return `this.config.${name}`;
    throw new Error(`spec error: ${where} refers to unknown name "${name}"`);
  });
}

/** Names a guard depends on, so we know how early it can run. */
function referenced(expr: string, names: Set<string>): Set<string> {
  const hits = new Set<string>();
  for (const [, name] of expr.matchAll(IDENT)) {
    if (names.has(name)) hits.add(name);
  }
  return hits;
}

// -------------------------------------------------------------- emitting

function emitBody(spec: Spec): string {
  const computed = spec.compute.map((step) => Object.keys(step)[0]);
  const allComputed = new Set(computed);
  const guards = spec.require ?? [];
  const inScope = new Set<string>();
  const lines: string[] = [];

  const emitGuardsReadyAfter = (step: number) => {
    for (const guard of guards) {
      const deps = referenced(guard.expr, allComputed);
      const ready = [...deps].every((d) => inScope.has(d));
      const isNew = !lines.some((l) => l.includes(JSON.stringify(guard.message)));
      const latest =
        deps.size === 0 ? -1 : Math.max(...[...deps].map((d) => computed.indexOf(d)));
      if (ready && isNew && latest === step) {
        const cond = compileExpr(guard.expr, spec, inScope, "require");
        lines.push(
          `if (!(${cond})) { throw new RuleViolation(${JSON.stringify(spec.rule)}, ${JSON.stringify(guard.message)}); }`,
          "",
        );
      }
    }
  };

  emitGuardsReadyAfter(-1); // guards that only need inputs

  spec.compute.forEach((step, i) => {
    const name = Object.keys(step)[0];
    const expr = compileExpr(step[name], spec, inScope, `compute.${name}`);
    lines.push(`const ${name} = ${expr};`);
    inScope.add(name);
    emitGuardsReadyAfter(i);
  });

  lines.push(`return ${spec.output};`);
  return lines.join("\n");
}

function emitFile(spec: Spec, specText: string, specPath: string): string {
  const hash = createHash("sha256").update(specText).digest("hex").slice(0, 12);
  const fields = (rec: Record<string, string>) =>
    Object.entries(rec)
      .map(([k, t]) => `  ${k}: ${t};`)
      .join("\n");

  const extensions = (spec.extensionPoints ?? [])
    .map(
      (name) => `
  /** Extension point declared in the spec. Override it in a hand written subclass. */
  protected ${name}(value: number, step: number): number {
    return Math.floor(value / step) * step;
  }
`,
    )
    .join("\n");

  return `// AUTO-GENERATED from ${specPath}
// Do not edit by hand. Run: npm run generate
// spec sha256: ${hash}

import { RuleViolation, clamp } from "../runtime";

export interface ${spec.rule}Inputs {
${fields(spec.inputs)}
}

export interface ${spec.rule}Config {
${fields(spec.config)}
}

${spec.description ? `/** ${spec.description} */` : ""}
export abstract class ${spec.rule}RuleBase {
  constructor(protected readonly config: ${spec.rule}Config) {}
${extensions}
  execute(input: ${spec.rule}Inputs): number {
${emitBody(spec)}
  }
}
`;
}

// ------------------------------------------------------------------ api

export async function generateFromSpec(specPath: string): Promise<string> {
  const specText = readFileSync(specPath, "utf8");
  const spec = parse(specText) as Spec;
  validate(spec);
  const raw = emitFile(spec, specText, specPath);
  // Prettier last, so template whitespace can never leak into the output.
  return format(raw, { parser: "typescript" });
}

const isCli = process.argv[1]?.endsWith("generate.ts");
if (isCli) {
  const specPath = "specs/position-size.yaml";
  const out = "src/generated/position-size.generated.ts";
  writeFileSync(out, await generateFromSpec(specPath), "utf8");
  console.log(`generated ${out} from ${specPath}`);
}
