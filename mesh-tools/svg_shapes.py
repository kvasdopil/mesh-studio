"""Read the vector character (assets/character.svg, from Ideogram's vectorizer) as a list of shapes.

The file is a flat stack of filled paths, back to front, in source pixels (1152 × 1536): the
first dark shape is the outline of the whole figure, the colours lie on top of it. Paths use
only absolute M, L, Q, C and Z, so they are flattened here without an SVG library.
"""
import re
import numpy as np
from PIL import Image, ImageDraw

PATH=re.compile(r'<path[^>]*/>')
NUMBER=re.compile(r'-?\d+(?:\.\d+)?')

def _flatten(d,steps=8):
    """Polygons (lists of points) for a path's subpaths."""
    polys=[];cur=[];pos=(0.0,0.0)
    tokens=re.findall(r'[MLQCZ]|-?\d+(?:\.\d+)?',d)
    i=0
    def take(n):
        nonlocal i
        vals=[float(t) for t in tokens[i:i+n]];i+=n
        return vals
    cmd=None
    while i<len(tokens):
        t=tokens[i]
        if t in 'MLQCZ':cmd=t;i+=1
        if cmd=='M':
            if cur:polys.append(cur)
            x,y=take(2);pos=(x,y);cur=[pos];cmd='L'
        elif cmd=='L':
            x,y=take(2);pos=(x,y);cur.append(pos)
        elif cmd=='Q':
            x1,y1,x,y=take(4);p0=pos
            for s in np.linspace(0,1,steps+1)[1:]:
                u=1-s;cur.append((u*u*p0[0]+2*u*s*x1+s*s*x,u*u*p0[1]+2*u*s*y1+s*s*y))
            pos=(x,y)
        elif cmd=='C':
            x1,y1,x2,y2,x,y=take(6);p0=pos
            for s in np.linspace(0,1,steps+1)[1:]:
                u=1-s
                cur.append((u**3*p0[0]+3*u*u*s*x1+3*u*s*s*x2+s**3*x,u**3*p0[1]+3*u*u*s*y1+3*u*s*s*y2+s**3*y))
            pos=(x,y)
        elif cmd=='Z':
            if cur:polys.append(cur)
            cur=[];cmd=None
    if cur:polys.append(cur)
    return polys

def shapes_in(text):
    """The filled paths in a piece of SVG, back to front: each with its element, polygons and fill."""
    shapes=[]
    for element in PATH.findall(text):
        d=re.search(r' d="([^"]+)"',element).group(1)
        fill=re.search(r'fill="([^"]+)"',element).group(1)
        shapes.append(dict(element=element,polys=_flatten(d),fill=fill))
    return shapes

def read_svg(path):
    """(document text, shapes) for a flat SVG."""
    text=open(path).read()
    return text,shapes_in(text)

def mask(shape,size=(1152,1536)):
    """The shape's coverage in source pixels (nonzero rule, as the SVG draws it)."""
    img=Image.new('L',size,0);draw=ImageDraw.Draw(img)
    for poly in shape['polys']:
        if len(poly)>2:draw.polygon(poly,fill=255)
    return np.asarray(img)>127
