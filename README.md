# Spec driven code generation: a small working example

A made up position sizing rule, not anyone's real logic. It exists to show three
things concretely:

1. **Behavior is generated, not just types.** The arithmetic and the guard in the
   generated file came out of the spec.
2. **Hand written code has a declared home.** The spec names its extension points.
   The generator emits the seam and never writes to the hand written file.
3. **Regeneration is safe.** Same spec produces the same bytes, and CI fails if the
   committed output drifts.

## Run it

```
npm install
npm run generate     # spec  ->  src/generated/position-size.generated.ts
npm test             # behavior + determinism
npm run check        # tsc --noEmit
```

## Layout

```
specs/position-size.yaml              the source of truth, hand written
tools/generate.ts                     the generator, ~190 lines, hand written
src/runtime.ts                        tiny support library, hand written
src/generated/position-size.*.ts      emitted, never edited, safe to delete
src/rules/position-size.ts            hand written override, generator never opens it
test/                                 behavior, determinism, and two bad specs
```

## What the generator actually does

Read YAML, check every name the spec mentions, emit TypeScript, run Prettier.
No AI, no network, no clock, no randomness.

The checking is the interesting part. A spec can only refer to declared inputs,
declared config, or a value computed earlier in the same rule, and it can only
call a builtin or an extension point it declared. Anything else fails generation
with a specific message rather than producing code that compiles and is wrong.
Two fixture specs in `test/fixtures/` prove it.

Guards are placed as early as they can run. In this example `riskPerUnit > 0` is
emitted immediately after `riskPerUnit` exists, which is before the division that
would otherwise blow up.

## The vocabulary, deliberately small

`+ - * / ( )`, comparisons, the builtins in `src/runtime.ts`, and whatever
extension points a spec declares. That is all.

It stays small on purpose. The way projects like this fail is the spec language
slowly turning into a badly designed programming language. The escape hatch is
meant to be cheap: if something does not fit the vocabulary, it becomes an
extension point and gets hand written, and that is a normal outcome rather than a
failure.

## What this does not show

One small rule with clean math. A real system has parts that will not reduce to a
spec this tidy, and those stay hand written in files like
`src/rules/position-size.ts`.

How much of a given system generates cleanly, and how much stays hand written, is
worth measuring against one real area rather than estimating from outside.
