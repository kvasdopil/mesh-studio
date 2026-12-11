# References

Pictures made while building the rig, to compare it against. None of them is read by the generator.

| File                          | What it is                                                                                                                          |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `leg-stretch-rig.png`         | Screenshot of the rig with the left leg stretched out to the side (before the hip fix).                                             |
| `leg-stretch-nano-banana.png` | Nano Banana 3's redraw of that screenshot with anatomically correct legs (`mesh-tools/reference_request.py`, prompt in the script). |
| `leg-stretch-compare.png`     | The two side by side: the rig on the left, the reference on the right.                                                              |
| `leg-stretch-after-fix.png`   | The rig in the same pose after the hip fix (left) beside the reference (right).                                                     |
| `lean-out-rig.png`            | The rig's first lean out after a far pointer: the input for the next one.                                                           |
| `lean-out-nano-banana.png`    | Nano Banana 3's redraw of it as a full reaching lean (prompt `lean-out` in `mesh-tools/reference_request.py`).                      |
| `lean-out-compare.png`        | The rig's lean after matching it (left) beside the reference (right).                                                               |
| `apose-30deg-nano-banana.png` | An earlier Nano Banana A-pose with the arms at about 30°, replaced by `assets/character-apose.png` (`mesh-tools/pose_request.py`).  |

The other generated sources live where the generator reads them: `assets/character-apose.png` (A-pose,
`pose_request.py`), `assets/depth-raw.png` and `assets/depth-apose-raw.png` (depth, `depth_request.py`),
`assets/parts/*/` (part sheets with each `request.json`, `parts_request.py`) and the Ideogram vectorisations
`assets/parts/*.svg`.
