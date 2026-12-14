# Repository map

**Page.** `src/app/page.tsx` renders Mesh Studio inside the shell `src/components/studio/` (`Studio.tsx`: full-window
scene, one side panel, and the compact controls `Section`, `Row`, `Slider`, `Select`, `Segmented`, `Check`).

**Mesh Studio.** `src/components/mesh-studio/MeshStudio.tsx` holds the state and the playback clock; `GazePad.tsx` is the
gaze gizmo, `useBehaviour.ts` runs the character's behaviour every frame and feeds it the pointer, `limbDrag.ts`
handles dragging and clicking on the scene, `spin.ts` turns her on a Ctrl-drag anywhere, `screen.ts` maps a pointer to
bind space.

**Character.** `src/lib/character/` is this character's behaviour and tuning, UI-free, over the generic engine:
`behaviour.ts` turns the shown pose into the drawn one (neck carry, following, emotions, hair), `follow.ts` (where she
looks), `blink.ts` (blinking), `hair.ts` (hair, fringe and bow springs), `emotions.ts` (the emotion library, the nose spot and the blend over a
pose), `poseTables.ts` (grids of precomputed leg poses and their interpolation; `yarn poses` writes `public/mesh/poses.json`) and `parts.ts` (twistable parts, hair limits, the start variants). `src/lib/mesh/` is UI-free: `rig.ts` (types and `parseRig`, the one guard for `rig.json`), `engine.ts` (FK,
skinning, UV rasteriser), `ik.ts` (two-bone IK for dragging hands and feet, the live touch IK for her arms, drag areas that turn one bone), `twist.ts` (twisting a part about its own axis), `draw.ts` (asset loading and one frame), `mouth.ts` (mouth warp), `speech.ts` (Talk lip
sync), `clips.ts` (clips, keyframe sampling) and `zip.ts` (adds `session.json` to the archive). Data and textures are in
`public/mesh/`, fetched through `src/lib/publicUrl.ts` (adds the GitHub Pages base path).

**Generator.** `assets/character.png` is its input. `mesh-tools/build.py` cuts the large parts, `details.py` adds limb
and face variants and writes the ZIP, `hair.py` separates the locks and the bow, `belt.py` cuts the apron's tie ends, `depth.py` gives every vertex and
bone a depth from `assets/depth-raw.png` and, for the arms and hands, `assets/depth-apose-raw.png` (both
requested by `depth_request.py`). The arms are bound in the A-pose of `assets/character-apose.png`
(`pose_request.py`); `limbs.py` measures its joints and the rig's rest angles. `lattice.py` lays the hexagonal mesh over every layer. The layers are drawn from
`assets/character-parts.svg`, rendered by `parts_canvas.py` (each part once per version of the SVG, cached in
`node_modules/.cache/parts-canvas`, as are the drawn variants). `parts_request.py`, `parts_atlas.py` and
`parts_svg.py` (with `svg_shapes.py`) split the pictures into whole parts, pack them on sheets for the vectorizer
(`sheet` for the figure, `limbs` for the A-pose arms, hands and gestures) and assemble that SVG, a later sheet
replacing parts of the same name. `mesh-tools/articulation.ts` checks
the rig with the app's own engine. [Running and dependencies](../README.md).
