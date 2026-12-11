# Pages

`/` is Mesh Studio, the only page. The scene fills the window and every control is in one compact panel on the right; below 720 px the scene takes the top half and the
panel scrolls under it. All text is English. Mesh Studio draws with Canvas 2D. Every asset ships with the site. The
session lives in the tab's memory and is saved only by an explicit download.

Mesh Studio: clips, full-body
or face camera, mesh and bone overlays, a reach-zone overlay (where she looks down, leans fully, and touches the
pointer with each hand, with the fade ring, green by each foot where it hops over the pointer and, above it up the leg, blue where the leg extends
instead (dashed where that eases in), and shaded
grey where she does not reach: around her head, over her
body, and too near each shoulder for an elbow pointing down), a shared gaze gizmo with per-eye controls, lips and jaw, joint angles, hand,
shoe and lid variants, keyframes, downloads, and layer visibility. She starts with her mouth shut and, for now, the apron layer (with its belt) hidden. The eyes follow the cursor unless Follow cursor is off; the head turns up to 10°
and nods up to 8° after them, and it leans up to 6° to the side, away from the pointer when looking up and towards it when looking down. The shoulders follow: the upper body takes a
third of the turn, and the spine and neck about half of the lean. With the pointer below her waist she bends towards
it at the waist (up to 8°) and turns her upper body towards it (up to 12°), as if looking for it; the arm on the pointer's side lifts a little
away from her body and forward, the hand hanging partly down. With the pointer on an arm's side, at any height, and
within its length of the shoulder, but not around her head (75 px from her eyes), over her body (between her
shoulders, down to the apron's hem) or where her elbow would have to point out or up (the hand would miss by 6–20 px:
the touch fades), that arm reaches to touch it with her fingertips: the hand stays in line with the forearm (the wrist bends
at most 25°) and its fingertips land on it (the reach is the arm's length from the rig plus the palm's 45 px). The arm
is solved live every frame, so the fingertips land on the pointer in any pose, and it straightens smoothly at the end of
its reach; a touch swings the hand up and out round the shoulder. The leg lifts and the weight shift below are solved
ahead of time (`public/mesh/poses.json`) and interpolated. Only one leg lifts at a time: the other starts only once the first is
back down, and each eases in and out of its lift, so she never jumps between poses. Out to her side, above and beyond a foot
(more than 34 px past it), she reaches with that arm however far the pointer is, and past her reach she leans out
after it (fully 110 px beyond), as in assets/references/lean-out-nano-banana.png: her weight on the front leg, straight
and planted; her pelvis tipped up to 14° with the front hip down; her back curving on towards the pointer at the
waist and below the ribs; her arms and shoulders in one straight line from hand
to hand (the reaching shoulder rising with the reaching arm, which points straight at the pointer, the other shoulder
never dropping (a shoulder rises up to 45° but does not drop against the chest, and the back one never tips more
than 10° below level), and the back arm pointing back out along the line); the back leg swung out about 48° with its knee bent a
little downwards; her
head turned well into the reach (up to 22°), smiling once she leans most of the way. The lean scales with how far to the side (not above or below) the pointer is and eases in
over about half a second. It and the feet dodging take turns: one waits until the other is back to rest. The scene
canvas takes the whole scene box: the camera frames the figure (or the face) in the middle and shows more around it. Her feet keep
out of the pointer's way: with it under a leg (below a third of the way down the thigh, down to 16 px under the sole,
within 34 px across of that foot and nearer it than the other), that foot hops up until its sole is 18 px above the
pointer, 12 to 32 px, only the knee bending outwards. Where the pointer is too high to hop over (by the ankle and
above, easing in over 14 px) the knee bends less (down to 30°) and the straightening leg swings outwards at the hip
instead. The foot stays level and the toes tip down. Her weight goes over the standing foot: the hips (and all of her
above them) slide 85% of the way to over that ankle, the standing leg staying straight and tipping about its ankle (so
the hips drop a little), and that foot stays where it was. With a leg up, the arm over the standing leg lifts out
for balance: 35% of the way for a hop, fully as the leg extends (upper arm 55°, forearm 15°, hand 10°), and the arm over the
lifted leg a third as much; only one leg lifts at a time: moving under the other leg lowers the first quickly and, once it is
down, lifts the second. A relaxed hand opens its palm while the pointer is next to it; each arm eases on its own, and an arm the pointer has left lowers slowly, easing in
and back to its pose when the pointer leaves the page or following stops. She blinks every 2 to 6 s, now and then twice, unless an emotion shows or her lids are posed shut. With her mouth shut she smiles
the closer the pointer comes to her face, fully within about 25 px of it (not while she talks). The head takes on only 40% of the neck's
bend. With Hair physics on, the back hair, the curls and the fringe hang towards the ground as the head tips, lag behind
its motion and sway a little; the headband's bow barely moves. All of this lies over the pose on screen; the pose and
the keys are unchanged. A Head nod slider sets the nod by hand. Dragging on the
scene poses her: a hand or a foot moves its limb by two-bone IK (an elbow keeps its bend side, a knee bends outwards, a
dragged foot keeps its angle to the floor; an elbow always points down, outwards when the arm
hangs: it bends fully (140°) while it points within 35° of down and straightens as it turns to the side (none at
85°), so the hand goes past a target it could only reach with the elbow out or up; an upper arm crosses in front of
her body by at most 25°; a joint eases into its limits over the last
15°, stiffening as it nears them); the head, neck, back hair, chest and apron each turn one bone, within
limits. A drag selects the joint it moved. A Ctrl-drag anywhere in the window, panel included, turns her whole figure
left or right (Body turn, within ±35°, past which the side curls cut across the cheek); the press reaches nothing under it, and Ctrl-click opens no context menu. A click without dragging on a hand or a foot switches it to its
next variant. Emotions (Happy, Laughing, Surprised, Scared, Sad, Angry, Sleepy, Wink, Shy, Skeptical,
Thinking) are built from brows, lids, gaze, mouth, head tilt and hands; clicking her nose or an emotion's button lays one
over whatever she is doing for two seconds, fading in and out, without changing the pose or the keys. The nose picks at
random and never repeats the emotion on screen. [Module map](../../structure.md).
