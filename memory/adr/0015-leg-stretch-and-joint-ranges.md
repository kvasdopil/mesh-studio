# 0015. Legs lift by swinging out at the hip; soft joint ranges

**Context.** Lifting a foot toward the pointer by two-bone IK alone folded the knee hard: a 30 px lift needed a 72°
bend. Tipping the leg toward the viewer (a pitch about the hip) was tried and rejected: the user wanted the leg
stretched out to the side. The arm IK picked whichever elbow side the arm already bent to, so dragged arms could flip
their elbows up or fold across the body, and every limit was a hard stop.

**Decision.** Lifts are 12–32 px. The feet keep out of the pointer's way: near a foot it hops (knee only) until its sole clears
the pointer by 18 px. Where the pointer is too high to hop over (ankle height and up) the knee's allowance falls to 30° and the whole leg swings outwards at the hip, up
to 90°, for the rest. Both are found
by bisection on the skeleton, in one family of poses, so the height stays exact through the change. The foot keeps its
angle to the floor, then tips its toes down. The engine gains root controls `hipX`/`hipY`; with a leg up the hips move
85% of the way over the standing ankle; that leg stays straight, tipping about its planted ankle, so the hips drop
along its arc. With a leg up the arm over the standing leg lifts out for balance, partly for a knee lift and fully as the leg extends. The arm IK always puts the elbow below the
shoulder–wrist line (outwards when the arm hangs). It bends fully only while it points nearly down and straightens
as it turns sideways, so a target near the shoulder that needs an elbow out or up is not reached; the touch skips such
targets, and the Reach zone overlay shades them grey with the head and body zones. Joints keep
to ranges: an upper arm crosses the body by at most 25°. They ease into each limit over the last 15° with a tanh.

**Consequences.** A lift toward the side reads as a leg stretched out with a slight knee bend, not a fold. The foot moves out
from under her as it rises. Dragged and touching arms never point the elbow up or cross far behind the apron.
