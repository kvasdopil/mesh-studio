"""The apron's tie ends: the two tails hanging under the bow, cut from the apron layer onto layers
of their own, each on a bone from where it leaves the bow, so they can swing (src/lib/character/
hair.ts gives them springs). The apron under them is drawn from the apron part alone."""
import numpy as np
import scipy.ndimage as nd
from parts_canvas import render

# The tails are the belt below this line (bind y); above it are the band, the loops and the knot.
CUT = 280
# Over this many bind px under the cut a tail fades from the hips onto its own bone.
FADE = 7
# Specks smaller than this (source px) under the cut are loop tips, not tails.
SPECK = 100


def build_ties(rig, layers, read, save, bounds, attachment, bone, mix, smooth):
    apron = layers['body']
    x0, y0, x1, y1 = bounds(apron)
    canvas = np.zeros((1536, 1152, 4), np.uint8)
    canvas[y0:y1, x0:x1] = read(apron)
    belt = render('belt')
    under = render('apron')
    yy, xx = np.indices(belt.shape[:2])
    tails, count = nd.label((belt[:, :, 3] > 16) & (yy >= CUT * 3))
    pieces = [i for i in range(1, count + 1) if (tails == i).sum() >= SPECK]
    pieces.sort(key=lambda i: xx[tails == i].mean())
    names = {'L': ('tieL', 'Apron tie · left'), 'R': ('tieR', 'Apron tie · right')}
    made = []
    for side, piece in zip('LR', pieces):
        id, label = names[side]
        # The tail with its soft edge, as drawn over the apron.
        edge = nd.binary_dilation(tails == piece, iterations=2) & (belt[:, :, 3] > 0) & (yy >= CUT * 3)
        picture = np.zeros_like(belt)
        picture[edge] = belt[edge]
        canvas[edge] = under[edge]
        ys, xs = np.nonzero(edge)
        top = xs[ys == ys.min()]
        bone(id, 'hip', round(float(top.mean()) / 3, 2), CUT)
        box = (int(xs.min() // 3) - 1, CUT - 1, int(xs.max() // 3) + 2, int(ys.max() // 3) + 2)
        crop = picture[box[1] * 3:box[3] * 3, box[0] * 3:box[2] * 3]
        layer = attachment(id, label, box, {'original': crop},
                           lambda x, y, id=id: mix('hip', id, smooth((y - CUT) / FADE * 2 - 1)), 2,
                           group='body')
        made.append(layer)
    apron['image'] = save('body', canvas[y0:y1, x0:x1])
    # Drawn just over the apron.
    for layer in reversed(made):
        rig['layers'].remove(layer)
        rig['layers'].insert(rig['layers'].index(apron) + 1, layer)
