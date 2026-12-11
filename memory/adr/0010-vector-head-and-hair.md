# 0010. Layers painted from a vector trace

**Context.** Hidden areas were guessed from neighbouring pixels: the skin under the eyes, the hair behind the face and
neck, the head under the curls. Turning, nodding and swinging hair uncovered those guesses. Ideogram's vectorizer
(one call, detailed mode) traced `assets/character.png` into `assets/character.svg`: 317 filled paths stacked back to
front over one dark silhouette of the whole figure, so most covered shapes are complete (the face under the eyes,
the hair masses behind the head).

**Decision.** `mesh-tools/svg_layers.py` repaints every layer's default picture from the SVG after the hair split and
before depth; drawn variants (palm, fist, front shoe, shut lids, other mouths) stay, and so does a picture that does
not match the trace where it shows (mean colour difference over 30: the eye whites and lids). A texture's origin comes
from its UVs, since textures may be padded past their mesh. The split by layer is kept in
`assets/character-layers.svg`: one group per rig layer, back to front in the rig's order, over the page and the
silhouette. The build reads the groups as they are, so a shape is moved to another layer by moving it to that group
in a vector editor; when the file is missing it is derived again, each shape going to the layer that shows at most
of its visible pixels in the neutral pose. Pure white shapes (gaps between curls, eye whites, teeth, highlights) stay
in their layer's group but are not painted. A repainted layer keeps its outline and mesh; its visible pixels show the SVG
as drawn, its hidden pixels the SVG without the groups of the layers above it, and where the art has nothing beneath
it keeps the painted fill; edges only a pose uncovers keep their ink line. `mesh-tools/svg_shapes.py` reads the paths
(absolute M, L, Q, C, Z) without an SVG library; Inkscape renders them. Shapes are not cut out per layer: many span
several layers.

**Consequences.** The neutral picture looks like the trace rather than the painting: the cheek blush is gone, the
strands inside the hair are simpler and the mouth shading differs a little. Turned heads, swinging hair and moved
limbs uncover drawn shapes instead of smears. Variants keep the painted style. A new trace changes the neutral picture
and needs a look at the face and at strong poses.

**Update.** Superseded by [0011](0011-parts-split-and-vectorized.md): the layers are drawn from whole vectorized
parts, and `svg_layers.py` with `assets/character-layers.svg` was removed.
