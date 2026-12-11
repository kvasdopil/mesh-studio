"""Pack split parts into a sheet for the vectorizer, with an atlas of where each came from.

    python mesh-tools/parts_atlas.py <sheet>

Reads the layers parts_request.py wrote (assets/parts/<split>/<k>-<layer>.png, on the source canvas),
cuts each part out (a layer holding a left and a right part is split at the figure's middle), and
packs them on a key-coloured page: assets/parts/<sheet>.png and assets/parts/<sheet>.json. The atlas
gives each part's box on the sheet, its scale there and its origin in source pixels, so the
vectorized sheet can be cut back into parts and put together again (parts_svg.py).
"""
import json
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as nd

root=Path(__file__).resolve().parents[1]
PARTS=root/'assets/parts'
# A colour the art never uses, so the vectorizer's background shapes can be told from paint.
KEY=(255,0,255)
WIDTH=2048
GAP=24
MIDDLE=576
# Back to front. (part, split, layer, side: None, or L/R for the screen-left or -right half, scale on the sheet)
LIST=[
 ('backhair','figure','backhair',None,1),
 ('legL','legs','legs','L',1),('legR','legs','legs','R',1),
 ('footL','legs','feet','L',1),('footR','legs','feet','R',1),
 ('armL','torso','arms','L',1),('armR','torso','arms','R',1),
 ('handL','torso','hands','L',2),('handR','torso','hands','R',2),
 ('body','shirt','body',None,1),
 ('apron','torso','apron',None,1),
 ('belt','torso','belt',None,1),
 ('face','head','face',None,1),
 ('whiteL','features','whites','L',3),('whiteR','features','whites','R',3),
 ('irisL','features','irises','L',3),('irisR','features','irises','R',3),
 ('lashL','features','lashes','L',3),('lashR','features','lashes','R',3),
 ('browL','features','brows','L',3),('browR','features','brows','R',3),
 ('mouth','features','mouth',None,3),
 ('bangs','head','bangs',None,1),
 ('hairband','head','hairband',None,1),
]
# The arms and hands as the rig binds them, in the A-pose, and the hand gestures: traced later on a sheet of
# their own, they replace the first sheet's arms and hands. Small parts are packed larger for the tracer.
LIMBS=[
 ('armL','apose','arms','L',2),('armR','apose','arms','R',2),
 ('handL','apose','hands','L',3),('handR','apose','hands','R',3),
 ('palmL','gestures','palms','L',3),('palmR','gestures','palms','R',3),
 ('fistL','gestures','fists','L',3),('fistR','gestures','fists','R',3),
]
SHEETS={'sheet':LIST,'limbs':LIMBS}

def _layer(split,layer):
    return np.asarray(Image.open(next((PARTS/split).glob(f'*-{layer}.png'))).convert('RGBA'))

def _cut(rgba,side):
    """The part's pixels: specks dropped, and only its own half for a paired layer."""
    solid=rgba[:,:,3]>=16
    labels,n=nd.label(solid)
    sizes=nd.sum(solid,labels,range(1,n+1))
    keep=np.zeros_like(solid)
    half=np.zeros_like(solid)
    if side:half[:,:MIDDLE]=side=='L';half[:,MIDDLE:]=side=='R'
    for k,(size,(cy,cx)) in enumerate(zip(sizes,nd.center_of_mass(solid,labels,range(1,n+1))),1):
        if size<40:continue
        piece=labels==k
        xs=np.nonzero(piece.any(0))[0]
        # A piece across the middle (the trousers, joined at the waist) is cut along it.
        if side and xs.min()<MIDDLE<=xs.max():keep|=piece&half;continue
        if side=='L' and cx>=MIDDLE or side=='R' and cx<MIDDLE:continue
        keep|=piece
    out=rgba.copy();out[:,:,3]=np.where(keep,rgba[:,:,3],0)
    return out

def build(sheet):
    cells=[]
    for name,split,layer,side,scale in SHEETS[sheet]:
        rgba=_cut(_layer(split,layer),side)
        ys,xs=np.nonzero(rgba[:,:,3]>=16)
        x0,y0,x1,y1=xs.min()-2,ys.min()-2,xs.max()+3,ys.max()+3
        img=Image.fromarray(rgba[y0:y1,x0:x1])
        if scale!=1:img=img.resize((img.width*scale,img.height*scale),Image.LANCZOS)
        # A hard edge on the key colour: a soft one would mix into purple the vectorizer keeps.
        a=np.asarray(img).copy();a[:,:,3]=np.where(a[:,:,3]>=128,255,0)
        cells.append(dict(name=name,img=Image.fromarray(a),origin=[int(x0),int(y0)],scale=scale))
    # Shelves, tallest first.
    x=y=GAP;shelf=0
    for c in sorted(cells,key=lambda c:-c['img'].height):
        w,h=c['img'].size
        if x+w+GAP>WIDTH:x=GAP;y+=shelf+GAP;shelf=0
        c['at']=[x,y];x+=w+GAP;shelf=max(shelf,h)
    height=y+shelf+GAP
    page=Image.new('RGBA',(WIDTH,height),(*KEY,255))
    for c in cells:page.alpha_composite(c['img'],tuple(c['at']))
    page.convert('RGB').save(PARTS/f'{sheet}.png')
    atlas={'sheet':[WIDTH,height],'key':KEY,'parts':{c['name']:{'box':[*c['at'],*c['img'].size],'scale':c['scale'],
           'origin':c['origin']} for c in cells},'order':[name for name,*_ in SHEETS[sheet]]}
    (PARTS/f'{sheet}.json').write_text(json.dumps(atlas,indent=1))
    print(f'{sheet} {WIDTH}×{height}, {len(cells)} parts')

if __name__=='__main__':
    import sys
    for sheet in sys.argv[1:] or SHEETS:build(sheet)
