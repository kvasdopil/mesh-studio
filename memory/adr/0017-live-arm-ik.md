# 0017. Arms solved live with two-bone IK

**Context.** The arm reaches came from precomputed tables (ADR 0016): poses solved in her neutral pose over a 5 px grid
and interpolated, with the pointer carried into the neutral pose. Once she leant out and her shoulders lined up with the
reaching arm, the tables no longer matched the pose she was in, and a separate straight-arm aim took over at the edge
of her reach. A review measured the fingertips about 8 px off in reaches, biased upwards, and found no third-party rig
worth adopting: games solve arms with analytic two-bone IK and a pole (Unity/Unreal Two Bone IK, Spine constraints),
which costs microseconds. The user agreed to replace the arm tables with that.

**Decision.** `twoBone` (src/lib/mesh/ik.ts) is the closed-form solve: upper arm, and forearm plus hand as one bone (so
the hand stays in line with the forearm and the fingertips land on the goal). The elbow points down, bending fully only
while it does, and keeps its side while bent until the other side is clearly lower (no flips as a goal passes over the
shoulder). Over the last 8 px either side of full reach the arm straightens on a quadratic ease (soft IK), fully
straight from there out, so an elbow never snaps straight. `touch` runs it every frame from the posed skeleton, five
passes, each through what the pose goes through next (her shoulders lining up, for the reaching arm) and the collarbone
driver, so the shoulder it solves from is where it lands; joint ranges are kept and the forearm aims from wherever its
elbow got to. A touch eases in and out by moving the goal round the shoulder (out to her side, never across her body)
from where the hand hangs, the angles blending in over the first quarter. The leg and weight tables stay.

**Consequences.** Fingertips land on reachable targets exactly (under 0.5 px) and a straight arm points at a far
target within 0.01°, in any pose, leaning or not. A frame still costs about 0.1 ms. Sweeping the pointer moves an arm at
most about 4° per frame; switching the reach from one side to the other at most about 9°. `poses.json` dropped from
150 KB to 12 KB. `yarn check:rig` checks the touch IK's accuracy, far aim and smoothness.
