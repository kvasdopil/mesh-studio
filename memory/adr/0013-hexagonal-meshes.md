# 0013. Hexagonal meshes

**Context.** Every layer was a square grid with each cell split along one diagonal. A bend spread along those
diagonals, so a twisted or turned layer creased in one direction, and the grid's rows and columns showed in the
mesh overlay.

**Decision.** `mesh-tools/lattice.py` lays a hexagonal lattice over each layer's box instead. Its rows are spaced
√3/2 of a step apart, every other row is shifted by half a step, and the points are joined into near-equilateral
triangles. Each row starts and ends on the box's sides, so the triangles tile the box exactly, and only triangles
over drawn pixels are kept. The steps are the same as before: about 10 bind px for the large layers, 5 for the
head, 2 to 4 for attachments.

**Consequences.** Every inner vertex has six neighbours, so a bend spreads evenly. The vertex and triangle counts
stay close to before. The neutral pose barely changes, because the weights are sampled at new points. The rig
format and the engine are unchanged.
