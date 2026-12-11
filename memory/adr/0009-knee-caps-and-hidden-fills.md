# 0009. Knee caps and outlined hidden fills

**Context.** A wide squat with a raised arm showed what the generator never painted: thin trouser outlines left on
the apron hem, jagged and smeared torso sides where the arms had covered them, flat-blue shoulder-lining ellipses
sticking out, sleeves stretched between a fixed top and a turned arm, scraps of strap that flew with the arm, and
hard knee corners from one leg layer blended across the knee.

**Decision.** In `mesh-tools/build.py` every hidden fill is closed into a smooth outline under the layers that cover
it and edged with the illustration's outline colour; the thigh's hidden top is a round hip. Below the hem, thin
vertical slivers go from the apron to the legs. Under the arms the body layer paints the apron (extended row by row)
and a smoothly shaded shirt instead of smearing nearby pixels; the shoulder-lining layers are gone. An arm keeps only
its main piece. The sleeve blend is narrow (181 ± 9), so the sleeve turns with the arm. Each leg is a rigid thigh
layer under a rigid shin layer with overlapping round caps at the knee: the thigh's cap has an ink arc, the shin's
cap none. Hidden thighs take their colours from the trousers just below the hem's shadow.

**Consequences.** The neutral pose renders as before except 115 pixels: the tip of the right lock over the sleeve
ends in an outline instead of a jagged cut, and two stray beige pixels by the apron's side became outline. The
apron's cast shadow on the strip of thigh between hem and knee still travels with a swung thigh. A fill is a guess at
what the frontal illustration never showed; a new source image needs a look at strong poses.

**Update.** The arms now hang behind the torso (see the domain spec), so the shirt painted under the arms is gone;
the arms' hidden parts continue under the torso instead.
