"""A hexagonal mesh over a layer's box: rows of points half a step apart from row to row, joined into
near-equilateral triangles, so every inner vertex has six neighbours and a bend spreads evenly in all
directions instead of along a square grid's diagonals.

The rows run from the box's top to its bottom, and every row starts and ends on the box's sides (a
shifted row has a half step at each end), so the triangles tile the box exactly.
"""
import math
import numpy as np


def hex_mesh(box, step, alpha, weights):
    """Vertices [x, y, u, v, weights(x, y)] and triangles for the box (x, y, X, Y in bind units)
    with points about `step` apart. Only triangles over pixels of `alpha` (the box's image, any
    scale, nonzero where drawn) are kept, and only their vertices."""
    x0, y0, x1, y1 = box
    width, height = x1 - x0, y1 - y0
    cols = max(1, round(width / step))
    rows = max(1, round(height / (step * math.sqrt(3) / 2)))
    ky, kx = alpha.shape[0] / height, alpha.shape[1] / width

    def row(j):
        """Point positions along row j, as fractions of the width."""
        if j % 2 == 0:
            return [i / cols for i in range(cols + 1)]
        return [0.0] + [(i + 0.5) / cols for i in range(cols)] + [1.0]

    vertices, triangles, index = [], [], {}

    def point(i, j, xs):
        if (i, j) not in index:
            x, y = x0 + width * xs[i], y0 + height * j / rows
            index[i, j] = len(vertices)
            vertices.append([round(x, 5), round(y, 5), xs[i], j / rows, weights(x, y)])
        return index[i, j]

    for j in range(rows):
        top, bottom = row(j), row(j + 1)
        # Walk both rows left to right; each step closes a triangle with the next point of the row
        # that lags behind.
        i = k = 0
        while i < len(top) - 1 or k < len(bottom) - 1:
            if k == len(bottom) - 1 or (i < len(top) - 1 and top[i + 1] <= bottom[k + 1]):
                corners = [(i, j, top), (i + 1, j, top), (k, j + 1, bottom)]
                i += 1
            else:
                corners = [(i, j, top), (k + 1, j + 1, bottom), (k, j + 1, bottom)]
                k += 1
            xs = [c[2][c[0]] for c in corners]
            ys = [c[1] / rows for c in corners]
            a, b = int(min(ys) * height * ky), int(np.ceil(max(ys) * height * ky)) + 1
            c, d = int(min(xs) * width * kx), int(np.ceil(max(xs) * width * kx)) + 1
            if alpha[a:b, c:d].any():
                triangles.append([point(*corner) for corner in corners])
    return vertices, triangles
