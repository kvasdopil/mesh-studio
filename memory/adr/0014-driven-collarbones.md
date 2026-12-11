# 0014. Collarbones driven by the upper arms

**Context.** The upper arms hung straight from the spine. A raised arm turned about a fixed shoulder point, so the
shoulder never lifted and the sleeve cap pivoted in place.

**Decision.** Each arm now hangs from a collarbone (`clavicleL/R`) that turns about the base of the neck. The
shirt's shoulders blend onto it from the neck out to the sleeve. The rig carries `drivers`: a bone adds a share of
another bone's angle beyond a start angle. Here each collarbone takes 0.16 of its upper arm's rise past 50°. (Both collarbones now pivot on the spine at
(192, 174), so the shoulder line swings about the spine; the share went down from a quarter when the pivots moved
in from 16 px out, keeping the shoulder's travel.)
The engine's `own()` applies drivers in the skeleton. The arm IK solves again from the moved shoulder, up to four
times, until it settles. The joint list names bones by id, so new bones need no position table.

**Consequences.** Raising an arm above the T-pose lifts the shoulder with it in clips, emotions, IK and the joint
sliders alike. A posed collarbone angle adds to the driven one. Rigs without `drivers` behave as before.
