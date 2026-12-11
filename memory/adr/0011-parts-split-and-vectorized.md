# 0011. Parts split whole, then vectorized on one sheet

**Context.** The vector trace of the whole picture ([0010](0010-vector-head-and-hair.md)) has one dark silhouette
under everything, and its shapes are cut where they show in the picture, not where the parts end: splitting it by
layer gives parts that are neither whole nor cleanly cut.

**Decision.** Nano Banana 3's layer decomposition splits the picture into parts with their hidden areas redrawn
(`mesh-tools/parts_request.py`, one call per split of up to five named parts, on the figure or on a crop of an
earlier split's layers). The splits: the figure into back hair, torso, arms, legs and head; the head into face
(bare, with ears), bangs, hairband and features; the features into brows, lashes, eye whites, irises and mouth; the
torso and arms into apron, belt, arms with their shirt sleeves (so an arm can rise to a T-pose) and hands; the
torso alone into the shirt body, its fabric covering the shoulders; the legs into trousers and shoes. A left and a
right part share a layer and are cut apart at the figure's middle. `parts_atlas.py` packs the 24 parts on one
magenta sheet (hands at 2×, face features at 3×) with an atlas of each part's box, scale and place on the figure;
Ideogram's vectorizer traces the sheet in one call; `parts_svg.py` cuts the trace back into parts and writes
`assets/character-parts.svg`, one group per part, back to front, each moved to its place. Magenta shapes inside a
part become holes in it.

**Consequences.** Every part is whole and has its own outline, so a moved part uncovers drawn art. The calls cost
about $2 (Gemini) and one Ideogram call. The model repaints what it redraws: the bare face came back lighter and
pinker than the neck and arms, so `parts_svg.py` gives each light shape of the face the picture's median colour
where it shows (skin, blush, ears, nose); the mouth stays a little smaller than in the picture.

**Update.** The rig is built from the parts (`parts_canvas.py`): each layer is a set of whole parts, the eye whites,
irises, lashes, brows and mouth are the face variants, and a lifted curl or bow uncovers the parts beneath it. The
shirt became its own layer under the arms, with the apron above them; the sleeves turn whole with the upper arm, so
the shirt's armhole line no longer crosses a lifted sleeve. The hairband is its own layer above the curls (the
bow is cut from it), so a turned head or a swinging curl never covers it. The grouped trace (`character-layers.svg`) and its
repaint are gone.
