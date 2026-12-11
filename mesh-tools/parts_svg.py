"""Cut the vectorized parts sheets back into parts and assemble the character as one grouped SVG.

    python mesh-tools/parts_svg.py

Reads each sheet's trace, assets/parts/<sheet>.svg, with its atlas <sheet>.json (parts_atlas.py), and writes
assets/character-parts.svg: one group per part, back to front, each moved from its box on the sheet
to its place on the source canvas (1152 × 1536). A path belongs to the part whose box holds it
whole; shapes in the key colour are the page: the one around everything is dropped, and one
inside a part is a hole, cut from that part through a mask. A part the model repainted in other
colours (the bare face) takes the picture's colours back: each light shape gets the picture's
median colour where it shows. A later sheet's part replaces the earlier one of the same name; its new
parts follow the last part they share with the earlier sheets.
"""
import json, re
from pathlib import Path
import numpy as np
from PIL import Image
from svg_shapes import shapes_in, mask as cover

root=Path(__file__).resolve().parents[1]
PARTS=root/'assets/parts'
SHEETS=['sheet','limbs']
# Largest colour distance from the key colour for a shape to count as page.
KEYED=90
# Parts whose redrawn colours drift from the picture.
RECOLOUR={'face'}
# Darkest fill that is recoloured (outlines keep theirs), and fewest showing pixels to measure.
LIGHT=110
MEASURED=120

def _colour(fill,stops):
    if fill.startswith('url('):
        colours=stops.get(fill[5:-1],['#000000'])
        return np.mean([_rgb(c) for c in colours],axis=0)
    return _rgb(fill)

def _rgb(hex):
    hex=hex.lstrip('#');return np.array([int(hex[i:i+2],16) for i in (0,2,4)])

def _stops(text):
    stops={}
    for gid,body in re.findall(r'<(?:linear|radial)Gradient id="([^"]+)"[^>]*>(.*?)</(?:linear|radial)Gradient>',text,re.S):
        stops[gid]=re.findall(r'stop-color="([^"]+)"',body)
    return stops

def _placed(shape,part):
    """The shape with its polygons moved from the sheet to the source canvas."""
    x,y,_,_=part['box'];ox,oy=part['origin'];s=part['scale']
    return dict(shape,polys=[[((px-x)/s+ox,(py-y)/s+oy) for px,py in poly] for poly in shape['polys']])

def _recolour(parts,order,paint,stops):
    picture=np.asarray(Image.open(root/'assets/character.png').convert('RGB'))
    for name in RECOLOUR:
        part=parts[name]
        # What is drawn over this part: the parts in front of it.
        above=np.zeros(picture.shape[:2],bool)
        for later in order[order.index(name)+1:]:
            for shape in paint[later]:above|=cover(_placed(shape,parts[later]))
        masks=[cover(_placed(shape,part)) for shape in paint[name]]
        for k,shape in enumerate(paint[name]):
            if shape['fill'].startswith('url(') or _rgb(shape['fill']).mean()<LIGHT:continue
            shows=masks[k]&~above
            for later in masks[k+1:]:shows&=~later
            if shows.sum()<MEASURED:continue
            colour='#%02x%02x%02x'%tuple(int(c) for c in np.median(picture[shows],axis=0))
            shape['element']=shape['element'].replace(f'fill="{shape["fill"]}"',f'fill="{colour}"',1)
            shape['fill']=colour

def build():
    parts={};sizes={};order=[];paint={};holes={};stops={};defs=[];lost=0
    for sheet in SHEETS:
        atlas=json.loads((PARTS/f'{sheet}.json').read_text())
        # Each trace numbers its gradients from zero: name them by sheet.
        text=re.sub(r'(id="|url\(#)',rf'\g<1>{sheet}-',(PARTS/f'{sheet}.svg').read_text())
        stops.update(_stops(text))
        found=re.search(r'<defs>(.*?)</defs>',text,re.S)
        if found:defs.append(found.group(1))
        key=np.array(atlas['key'])
        boxes={name:p['box'] for name,p in atlas['parts'].items()}
        for name in boxes:parts[name]=atlas['parts'][name];sizes[name]=atlas['sheet'];paint[name]=[];holes[name]=[]
        after=len(order)
        for name in atlas['order']:
            if name in order:after=order.index(name)+1
            else:order.insert(after,name);after+=1
        for shape in shapes_in(text):
            points=np.array([p for poly in shape['polys'] for p in poly])
            if not len(points):continue
            (x0,y0),(x1,y1)=points.min(0),points.max(0)
            owner=next((n for n,(x,y,w,h) in boxes.items() if x-4<=x0 and y-4<=y0 and x1<=x+w+4 and y1<=y+h+4),None)
            keyed=np.abs(_colour(shape['fill'],stops)-key).sum()<=KEYED
            if owner is None:
                if not keyed:lost+=1
                continue
            (holes if keyed else paint)[owner].append(shape)
    _recolour(parts,order,paint,stops)
    body=[]
    for name in order:
        part=parts[name];x,y,_,_=part['box'];ox,oy=part['origin'];s=part['scale']
        move=f'translate({ox} {oy}) scale({1/s:.6g}) translate({-x} {-y})'
        mask=''
        if holes[name]:
            mask=f' mask="url(#hole-{name})"'
            body.append(f'<mask id="hole-{name}" maskUnits="userSpaceOnUse" x="0" y="0" width="{sizes[name][0]}" '
                        f'height="{sizes[name][1]}"><rect width="{sizes[name][0]}" height="{sizes[name][1]}" fill="#fff"/>'
                        +''.join(re.sub(r'fill="[^"]+"','fill="#000"',h['element']) for h in holes[name])+'</mask>')
        body.append(f'<g id="{name}" inkscape:label="{name}" inkscape:groupmode="layer" transform="{move}"{mask}>'
                    +''.join(p['element'] for p in paint[name])+'</g>')
    # Masks are defined in the moved group's own space, so they sit inside it as well.
    body=[b.replace('<mask ','<defs><mask ',1).replace('</mask>','</mask></defs>',1) if b.startswith('<mask') else b for b in body]
    svg=('<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" '
         'viewBox="0 0 1152 1536" width="1152" height="1536">'+('<defs>'+''.join(defs)+'</defs>' if defs else '')+''.join(body)+'</svg>')
    (root/'assets/character-parts.svg').write_text(svg)
    counts=', '.join(f'{n} {len(paint[n])}' for n in order)
    print(f'character-parts.svg: {counts}; {lost} painted shapes outside every part')

if __name__=='__main__':build()
