# RECONCILE NOTE — shader-sculptor

Auto-generated during git reconcile pass (register row XC-VCS-3), 2026-07-13.

## The fork

`origin/main` and this branch (`protection-local-work-2026-07-12`) build on
**two different base geometries** for the sculpture. `git merge-tree` produces
real conflicts across 5 files; `lib/sculpt/slice.ts` has one conflict hunk
that is ~100 lines wide (the entire base-geometry function). Too
judgment-heavy to auto-merge — needs a 30-second product pick from Eashan.

## What `origin/main` has (commit `55212bd`, 2026-05-25)

**feat(shader-sculptor): four distinct artworks instead of one icosahedron**

- `createBaseSculptGeometry()` is rewritten to accept a `SculptVariant`
  (`"ribbon" | "glass-ring" | "metallic-cloth" | "neon-sphere"`) and generates
  one of four completely different procedural geometries
  (`makeRibbon`, `makeGlassRing`, `makeMetallicCloth`, `makeNeonSphere`),
  replacing the single deformed-icosahedron approach entirely.
- Corresponding updates in `abstract-form.tsx`, `sculpture-canvas.tsx`,
  `lib/sculpt/shaders.ts`, `lib/store/fragments.ts` to support variant
  selection.

## What this branch (parked local work, committed 2026-07-13 01:29) has

**365 insertions / 125 deletions across 8 files:**

- Still built entirely on the **old single deformed-icosahedron** base
  geometry (no `SculptVariant`, no ribbon/glass-ring/metallic-cloth/neon-sphere)
  — it doesn't know origin's rewrite happened.
- New `lib/sculpt/recall.ts`, `lib/sculpt/ripple.ts` rework, `lib/sculpt/vortex.ts`
  rework — independent interaction/effect features layered on the icosahedron.
- Changes to `abstract-form.tsx`, `sculpture-canvas.tsx`, `shaders.ts`,
  `slice.ts`, `fragments.ts` that assume the old single-geometry shape.

## Why it can't be merged mechanically

`createBaseSculptGeometry()` in `slice.ts` is the crux: origin replaced it
wholesale with a 4-variant system; local kept and extended the original
single-icosahedron function. These are **two incompatible base architectures**
— local's `recall`/`ripple`/`vortex` effects were built and presumably tuned
against the old icosahedron's geometry, and there's no guarantee they still
look right (or run without shape-related bugs) against origin's 4 new
geometries without a human eyeballing the render.

## The pick

1. **Take origin's 4-artwork-variant system** as the base, then hand-port
   local's recall/ripple/vortex interaction work onto each of the 4 new
   geometries (more work, but likely the intended direction given the
   commit's explicit framing "four distinct artworks instead of one").
2. **Take local's icosahedron-based interaction work** as the base, then
   decide later whether to also add the 4-artwork variant system.
3. **Pick one side and drop the other.** Fastest, loses real work either way.

Branches are both intact and untouched:
- `origin/main` @ `55212bd`
- `origin/protection-local-work-2026-07-12` @ `5852c3a` (this branch)

No merge was pushed. Local `main` was reset to match `origin/main` so the working
tree is clean; this side branch still holds 100% of the parked work.
