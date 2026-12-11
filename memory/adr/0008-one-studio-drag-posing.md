# 0008. One studio, posed by dragging

**Context.** The site had two studios: Pose Studio, a 2.5D SVG rig of an older character with its own IK handles, and
Mesh Studio, the skinned baker. Mesh Studio was posed only through joint sliders, and the skull, neck and hair shared
one bone, so the head could not nod without bending the neck.

**Decision.** By the owner's choice Pose Studio, its sprites and `/mesh` are gone; Mesh Studio is `/`. Posing moved onto
the scene: a hand or a foot is dragged by an analytic two-bone IK (`src/lib/mesh/ik.ts`) in local FK angles, with the
body turn undone at the depth of the end joint. Elbows keep the side they bend to; knees always bend outwards, and a
dragged foot keeps its angle to the floor. The head, neck, back hair, chest and apron are areas that turn one bone so
the grabbed point follows the pointer; the neck sits next to its pivot, so it steers by a lever at the face. The
generator adds a `head` bone under `neck`: face parts and hair hang on it, and the neck skin blends head → neck →
spine. Hip joints moved up under the apron and knees down to just below its hem, so the legs bend at full length.

**Consequences.** The neutral pose renders as before apart from a few leg pixels around the knees (new weights and
longer leg underpainting). Rigs and saved keys that set `neck` now bend the neck, not the skull; set `head` to nod.
`yarn check:rig` asserts the IK. The old Pose Studio stays only in the repository's first commit (`dist/`).
