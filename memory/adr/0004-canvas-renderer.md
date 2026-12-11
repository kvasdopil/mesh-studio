# 0004. Canvas 2D renderer

Mesh Studio runs FK, weight blending and UV-triangle rasterisation in the browser on a 2D canvas. One drawing path then
works without WebGL, and vertices can be checked apart from the UI (`yarn check:rig` uses the same engine). The cost is
CPU work on every frame. A rasteriser change is checked on the neutral frame, strong bends and the face close-up.
[Rig contract](../spec/domain/index.md).

Update: the canvas is sized to the device pixels of the box it fills, capped at the textures' own resolution for the
camera (1152 px across the whole figure, about 426 px for the face). A fixed 576 px canvas skipped every other texel and
looked jagged. Past the cap the browser's smooth scaling of the canvas does the magnifying, which costs nothing, where
bilinear sampling in the rasteriser cost about 100 ms a frame on the face.
