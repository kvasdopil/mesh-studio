# 0016. Precomputed reach and lift poses

**Superseded for the arms by [0017](0017-live-arm-ik.md):** arms are solved live now; the leg and weight tables stay.

**Context.** The behaviour ran IK every frame: each touching arm solved its reach several times (the wrist goal follows
the new elbow, and the driven collarbone needs re-solving), a lifted leg bisected its lift on the full skeleton, and the
weight shift planted the standing foot by IK. The user asked for the poses inside the reach zones to be calculated
ahead of time and interpolated, so no IK runs while she moves.

**Decision.** `bakePoses` (src/lib/character/behaviour.ts) solves, in her neutral pose: each arm's angles (upper, lower,
wrist) and the wrist's miss for fingertip goals on a 5 px grid around its shoulder, on its own side, out to its reach
plus the touch fade; each leg's hip swing and knee bend for lifts 0–32 px by 1 px and stretches 0–1 by 0.05; and the
weight shift (hip offset, standing thigh and shin) for lifts 0–1 by 0.05. `yarn poses` writes them to
`public/mesh/poses.json` (about 150 KB); `build.py` runs it after a rebuild and `yarn check:rig` fails while it is out
of date. The page loads the file and interpolates linearly between grid points (`poseTables.ts`); without the file it
solves the tables itself, which takes about a second. A pointer is carried into the neutral pose relative to the arm's
collarbone and the chest's angle, so a leaning or turned chest still finds its pose. Dragging a limb by hand still uses
IK.

**Consequences.** A frame of the behaviour costs about a sixth of what it did (0.06 ms instead of 0.34 ms in Node).
Poses match live IK within a few degrees (95% of frames under 4°); they differ most where an arm only half reaches, low
by the hips. The tables assume her neutral pose: a pose set by hand moves the leg lifts with it, but the arm and weight
tables don't follow it. Changing the IK, a behaviour constant behind these poses or the rig means running `yarn poses`.
