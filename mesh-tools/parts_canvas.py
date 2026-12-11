"""Render groups of the parts SVG (assets/character-parts.svg) on the source canvas.

The rig's layers are drawn from these whole parts: render('armL','handL') is the left arm with its
sleeve and hand, back to front in the SVG's order, as RGBA in source pixels (1152 × 1536).
Each part is rendered by Inkscape once per version of the SVG and kept in node_modules/.cache;
a group of parts is laid one over another here.
"""
import hashlib, io, re, subprocess
from functools import cache
from pathlib import Path
import numpy as np
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
SVG=ROOT/'assets/character-parts.svg'

@cache
def _pieces():
    """(document head, {part: its mask definition and group}) in the SVG's order."""
    text=SVG.read_text()
    # Written by hand or saved by Inkscape (attributes on lines of their own, parts as layers).
    group=r'(<g\b[^>]*?\bid="([^"]+)"[^>]*>.*?</g>)'
    hole=r'(<defs\b[^>]*>\s*<mask\b[^>]*?\bid="hole-([^"]+)".*?</mask>\s*</defs>)'
    start=min(m.start() for m in (re.search(group,text,re.S),re.search(hole,text,re.S)) if m)
    pieces={}
    for piece,name in re.findall(group,text,re.S):
        pieces[name]=piece
    for mask,name in re.findall(hole,text,re.S):
        pieces[name]=mask+pieces[name]
    return text[:start],pieces

CACHE=ROOT/'node_modules/.cache/parts-canvas'

def png(svg):
    """An SVG document drawn by Inkscape as RGBA, cached on disk by the document's text."""
    file=CACHE/'drawn'/(hashlib.sha1(svg.encode()).hexdigest()[:20]+'.png')
    if not file.exists():
        result=subprocess.run(['inkscape','--pipe','--export-type=png','--export-area-page','--export-filename=-'],
                              input=svg.encode(),stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,check=True)
        file.parent.mkdir(parents=True,exist_ok=True);file.write_bytes(result.stdout)
    return np.array(Image.open(file).convert('RGBA'))

@cache
def _part(name):
    """One part, straight RGBA as float in 0..1, rendered once per version of the SVG."""
    head,pieces=_pieces()
    if name not in pieces:raise KeyError('not in the parts SVG: '+name)
    folder=CACHE/hashlib.sha1(SVG.read_bytes()).hexdigest()[:16]
    file=folder/f'{name}.png'
    if not file.exists():
        result=subprocess.run(['inkscape','--pipe','--export-type=png','--export-area-page','--export-filename=-'],
                              input=(head+pieces[name]+'</svg>').encode(),stdout=subprocess.PIPE,
                              stderr=subprocess.DEVNULL,check=True)
        folder.mkdir(parents=True,exist_ok=True);file.write_bytes(result.stdout)
    return np.asarray(Image.open(file).convert('RGBA'),dtype=np.float32)/255

@cache
def _render(names):
    _,pieces=_pieces()
    colour=np.zeros((1536,1152,3),np.float32);cover=np.zeros((1536,1152,1),np.float32)
    for name in [n for n in pieces if n in names]:
        part=_part(name);a=part[:,:,3:]
        colour=part[:,:,:3]*a+colour*(1-a);cover=a+cover*(1-a)
    rgb=np.where(cover>0,colour/np.maximum(cover,1e-6),0)
    return np.round(np.dstack([rgb,cover])*255).astype(np.uint8)

def render(*names):
    """The parts drawn together, back to front, on a transparent source canvas (a fresh copy)."""
    missing=[n for n in names if n not in _pieces()[1]]
    if missing:raise KeyError('not in the parts SVG: '+', '.join(missing))
    return _render(tuple(sorted(names))).copy()
