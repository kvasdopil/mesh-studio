# Rig, variants and keys

The base coordinate system is 384 × 512 with the origin top left. L/R mean sides of the screen. A vertex holds its
source x/y, normalised UVs and "bone index, weight" pairs; the weights sum to one. Bones inherit their parents' local
angles. The back bends at two joints, the waist (spine, blending over y 224–286) and below the ribs (chest, over
y 192–232), so a lean curves; the chest carries the collarbones and the neck, and the neck carries the head: the face, brows, lids, jaw and hair hang on the head
and the neck skin bends between the head and the chest. A `bangs` bone, from the parting, carries the fringe between
the headband and the brows. The back hair is filled as one shaded mass down to the shoulders behind the face, neck and
collar, so a swinging head or curl uncovers hair, not a hole. Every layer is drawn from whole parts of
`assets/character-parts.svg` (drawn variants stay drawn): a covered part is complete beneath what covers it, so a
moved layer uncovers drawn art. The hairband is a layer of its own above the bangs and the side curls, and
the bow's loops and knot are cut from it. Where the picture draws the left curls over the band, the band is cut
open, with a thin ink edge, so the hair beneath shows through as drawn. The legs turn at the hips high under the shirt's hem (y 292), bend at
the knees about halfway down (y 381, the thigh a little longer than the shin) and at the ankles at the top of the shoes
(y 460). The trouser leg and its ankle are rigid on the shin, ending in a round cap of skin hidden under the shoe, and
the shoe is rigid on the foot (its front blending onto the toe), so a turned foot never bends the trouser hem or folds
the shoe.
Each leg is two rigid pieces, a thigh layer (blended with the hip at its top) drawn just before the shin layer, with the
shoe on its own layer over it; their round caps overlap at the knee, the thigh's behind with an ink arc, so a bent knee stays round.
The shirt lies under the arms and the apron over them. The arms and hands are bound in an A-pose, as drawn: the
rig's `rest` angles, which the skeleton adds to every pose, hang them down, so an angle of 0 means arms down. A
sleeve's round cap lies over the shirt's shoulder, so the shoulder has no seam line, and a lifted arm shows the
drawn sleeve and armpit. Upper arm and forearm blend across the elbow along the arm. Each arm hangs from a
collarbone that turns about the spine at the base of the neck (both pivot at (192, 174), so the shoulders swing as
one line about the spine) and carries the shirt's shoulder; the rig's `drivers` shrug it
by a quarter of the upper arm's rise past 50°, and the arm IK solves again from the moved shoulder. Whatever
a layer hides under another is filled with neighbouring colours and edged in the outline colour, so an uncovered edge
looks drawn; the neutral pose is unchanged by these fills.
Controls `hipX`/`hipY` move the root (and so the whole body) in bind px. A control `<bone>Twist` turns that bone and its descendants about a vertical axis through the bone, before skinning;
a vertex turns by its weight share in that subtree. The upper body turns on its depth map; hands and feet, whose
depth is noisy and whose outline is in the texture, turn as cards with a gentle bulge and never fold up to ±60°. The foot and toe share a weight region; the front shoe view also changes the pivot and the weights.
The control `headPitch` nods the head about a horizontal axis through the head joint: a vertex moves by its weight share
on the head's subtree, deep points (nose, chin) further than the edges. Inside a layer, triangles are drawn far to near
by mean depth, so a turned cheek covers the hair behind it; in the neutral pose nothing overlaps and the picture is
unchanged. Every layer's mesh is a hexagonal lattice: rows of points half a step apart from row to row, joined into
near-equilateral triangles (about 10 px; skin attachments 2 to 4 px). The head layer is finer (about 5 px) and has sharper depth than other layers, so the chin stands clear of
the neck; the loose curls keep the smoother depth, which holds them beside the cheek.

Hands have relaxed, open-palm and fist variants, all drawn parts. The pupil is clipped to the visible area of the open lid. At a mouth
opening of 0% every lip shape closes; 65% reproduces the painted smile. The back hair, locks, knot and bow loops have
their own angles. The apron's two tie ends hang under the bow on layers of their own (`tieL`, `tieR`, grouped with the
apron), each on a bone from the hips where it leaves the bow, fading onto it over 7 px; the apron under them is drawn
from the apron part. They swing as springs like the hair, hanging down as the hips tip and thrown by the hips' motion.
The arms and hands lie under the shirt and the apron; the shirt is a layer of its own. The thighs blend from the hips
onto their own bone across a slanted band: narrow on the outer side, just under the hem (y 289–305),
where a leg swung out squeezes the hip and its top corner slides under the shirt, and wide towards the crotch
(y 296–340), where the inner thigh stretches. The hip's outline runs straight into a raised thigh, as in
`assets/references/leg-stretch-nano-banana.png`.

A key holds the angles, head and body turns, numeric controls and discrete variants. Neighbouring keys are one second
apart; numbers are interpolated and variants switch at the middle of the segment. The keyframes JSON and `session.json`
inside the downloaded ZIP hold the current pose and the keys. [Field reference](../../../public/mesh/README.txt).
