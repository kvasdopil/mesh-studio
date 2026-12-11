# 0007. Turning on a depth map

**Context.** Turns moved each layer by a hand-set depth: hair −9, limbs 4, body 10, and a Gaussian bump on the face.
Every point of a layer moved alike, so arms, legs and hair looked flat when the character turned.

**Decision.** Nano Banana 3 estimates metric depth for the whole illustration (`mesh-tools/depth_request.py`); the
answer is kept as `assets/depth-raw.png` and the generator (`mesh-tools/depth.py`) stores a depth `z` on every vertex
and bone (rig format `mesh-studio-4`). Layers that form one surface share a depth field, so seams stay closed: an
attachment goes with its base layer, and hair with the head. Hidden underpainting takes the depth of the nearest pixel
where its surface shows. Below the chest, depth is measured against a smoothed reference down the middle of the body,
because the model tilts the figure like a floor; the head keeps its relief. One metre of model depth is 150 bind
pixels. The engine turns the head about the depth of the neck bone; rigs without `z` keep the old constants.

**Consequences.** The neutral pose is unchanged pixel for pixel. Turned views show volume (arms tuck behind the apron,
hair swings around the head) at about twice the old parallax. The model's depth is not reproducible and reinterprets
some hair detail; a new map needs a rebuild and a look at the turns. Python and Inkscape remain the generator's only
local dependencies; the depth request needs a Gemini key.
