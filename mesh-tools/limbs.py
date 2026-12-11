"""The arm joints of the A-pose the rig is bound in, measured on the parts, and the rest angles that
hang the arms down as in the original picture.

The wrist is where the arm meets its hand; the elbow lies on the line from shoulder to wrist as far
along it as in the original picture. The rest angles turn the upper arm and the forearm from the A-pose
to the original arms-down directions, so a pose of 0° looks like the picture and every clip, emotion and
IK target keeps its meaning.
"""
from functools import cache
import math
import numpy as np
from scipy import ndimage as nd
from parts_canvas import render

# The original picture's joints (bind units): the shoulder is the same in both poses.
SHOULDER = {'L': (149, 184), 'R': (235, 184)}
ELBOW = {'L': (140, 246), 'R': (244, 246)}
WRIST = {'L': (129, 300), 'R': (255, 300)}


def _angle(a, b):
    return math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))


@cache
def joints(side):
    """{'shoulder','elbow','wrist': (x, y) in the A-pose, 'rest': {bone: degrees}} for one side."""
    arm = render('arm' + side)[:, :, 3] > 127
    hand = render('hand' + side)[:, :, 3] > 127
    seam = arm & nd.binary_dilation(hand, iterations=4)
    ys, xs = np.nonzero(seam)
    wrist = (round(float(xs.mean()) / 3, 2), round(float(ys.mean()) / 3, 2))
    shoulder = SHOULDER[side]
    s, e, w = shoulder, ELBOW[side], WRIST[side]
    along = math.dist(s, e) / (math.dist(s, e) + math.dist(e, w))
    elbow = tuple(round(shoulder[i] + (wrist[i] - shoulder[i]) * along, 2) for i in (0, 1))
    upper = _angle(s, e) - _angle(shoulder, elbow)
    lower = _angle(e, w) - _angle(elbow, wrist) - upper
    return {'shoulder': shoulder, 'elbow': elbow, 'wrist': wrist,
            'rest': {'upper' + side: round(upper, 3), 'lower' + side: round(lower, 3)}}


def along(side, x, y, origin, towards):
    """Distance of (x, y) past `origin` in the direction from `towards`'s joint to `origin`'s."""
    j = joints(side)
    ox, oy = j[origin]
    tx, ty = j[towards]
    d = math.dist((ox, oy), (tx, ty))
    return ((x - ox) * (ox - tx) + (y - oy) * (oy - ty)) / d
