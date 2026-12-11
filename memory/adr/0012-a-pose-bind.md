# 0012. Arms bound in an A-pose

**Context.** The arms were cut from a picture where they hang down beside the apron. A lifted arm uncovered an
armpit nobody had drawn, so the sleeve was stretched under the apron and given a hand-made outline, and the open
palm and fist were drawn in code and never matched the painted hand.

**Decision.** Nano Banana 3 repaints the picture with the arms in an A-pose, about 33° from the body, with everything
else unchanged (`mesh-tools/pose_request.py`, `assets/character-apose.png`). Then it splits the arms with their
sleeves, the hands, and an open palm and a fist in the same style (`parts_request.py`, splits `apose` and
`gestures`). They are packed on a second sheet (`parts_atlas.py limbs`), vectorized with one Ideogram call, and
replace the arms and hands in `assets/character-parts.svg`. The rig binds the arms in this pose. `limbs.py` measures
the wrist where arm meets hand and puts the elbow the same share along the arm as in the original picture. The
rig's `rest` angles turn the upper arms and forearms back down, and the skeleton adds them to every pose. An angle
of 0 still means the arms hang down, so clips, emotions, IK and saved keys keep their meaning. The arms' and hands'
depth comes from a depth map of the A-pose picture, moved onto the first map's scale by the two maps' median
difference on the body.

**Consequences.** A raised arm shows a drawn sleeve and armpit with no outline hacks. The hands and their palm and
fist variants are whole drawn parts. The neutral pose bends the arm through the rest angles, so it differs a little
from the original picture at the shoulder and elbow. A new pose picture means new parts, one more vectorizer call
and a new arm depth map.
