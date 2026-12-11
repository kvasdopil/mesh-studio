# 0005. Baked assets next to the code

The site ships finished PNGs, the rig JSON and the ZIP in `public/`, so the studios need no build step for data and the
site stays fully static. A reproducible build starts from the source illustration and the generator's mask scripts.
Changing a mask means rebuilding the data and checking the scene. [File map](../structure.md).
