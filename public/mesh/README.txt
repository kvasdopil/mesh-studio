Mesh Studio. A self-contained rig in 384 × 512 coordinates, origin at the top left.
The PNG layers hold the original pixels; under overlaps the neighbouring colours are
continued and the hidden edges carry the outline colour. Draw order follows the order of layers in rig.json. Each vertex is
[x, y, u, v, [[bone index, weight], ...], z]. UVs are normalised. z is depth in
bind pixels towards the viewer, from a depth map of the illustration. Triangles hold
vertex indices. A bone is [name, parent name, x, y, z] in the global neutral pose. Angles are
local; positive rotation is clockwise. The engine performs linear blend skinning of
bone transforms and rasterises the UV triangles. A turn by angle a moves a point to
x' = 192 + (x − 192)·cos a + z·sin a; the head turns about the depth of the neck bone.
Turning is limited by the frontal illustration. The archive contains the source rig.

Extended rig. L and R mean screen sides. Each leg is thighL/R (rigid on the thigh)
under legL/R (rigid on the shin, with the shoe); round caps overlap at the knee. The chains shin → foot → toe and
lower → wrist inherit local angles. The front shoe view uses frontWeights and
frontPivot. Spine → neck → head. The head carries brow, lid, jaw and the hair bones, and each lid carries its pupil.
variants lists the textures. openOnly ties the visibility of the iris and outline to
the open lid on the same side. The upper outline masks the iris.
session.json in a ZIP downloaded from the app holds the current pose and the keys.
In a pose, angles are local degrees, head/body are turns, skins are variants,
controls are numbers from −100 to 100 (jaw from 0 to 100). A segment lasts one
second; numbers change smoothly, variants switch at the middle of the segment.

Pose format version 3. controls.jaw is the mouth opening from 0 to 100; the original
smile is at 65. Zero closes the lips for every shape. The gizmo sets lookXL/R and
lookYL/R. The bones hairBack, lockL/R and bowKnot → bowL/R drive the hair and the bow.
