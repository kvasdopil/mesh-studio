"""Give every vertex and bone a depth z from assets/depth-raw.png.

The arms and hands are bound in the A-pose, so their depth comes from assets/depth-apose-raw.png, a
map of that picture, moved onto the first map's scale by the two maps' median difference on the
body they share.

The map is Nano Banana 3 metric depth (see mesh-tools/depth_request.py): a lossless PNG
whose colours walk black → red → yellow → green → cyan → blue → magenta → white from
near to far. z is in bind pixels, positive towards the viewer; the engine turns with
x' = 192 + (x - 192)·cos θ + z·sin θ.
"""
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from parts_canvas import render

# Bind pixels per metre of model depth. The model's metres are about twice life size on
# this cartoon (the side hair sits 0.4 m behind the nose); this keeps the head about as
# deep as it is wide.
SCALE = 150
# Depth is smoothed over this many source pixels, so a small attachment moves as one piece.
BLUR = 15
# The head keeps sharper relief: the chin stands clear of the neck, the cheeks of the hair.
SURFACE_BLUR={'head':5}
# Surfaces that share one depth field (see add_depth).
MERGE = {'hair':'head'}
CORNERS = np.array([[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,1,1],[0,0,1],[1,0,1],[1,1,1]],float)

def metres(rgb):
    """Decode the rainbow colour path to metres (Gemini cookbook encoding, sharp corners)."""
    colours,inverse=np.unique(rgb.reshape(-1,3),axis=0,return_inverse=True)
    p=colours/255.0;best=np.full(len(p),np.inf);w=np.zeros(len(p))
    for i in range(7):
        a=CORNERS[i];edge=CORNERS[i+1]-a
        t=np.clip((p-a)@edge,0,1);dist=((p-a-t[:,None]*edge)**2).sum(1)
        closer=dist<best;best[closer]=dist[closer];w[closer]=(i+t[closer])/7
    w=np.minimum(w,1-1e-6)
    return (10*((1-w)**-0.5-1))[inverse.ravel()].reshape(rgb.shape[:2])

def _map(file):
    """A depth map in metres on the source canvas, and where it is the figure."""
    raw=np.asarray(Image.open(file).convert('RGB'))
    depth=np.asarray(Image.fromarray(metres(raw).astype(np.float32)).resize((1152,1536),Image.NEAREST),float)
    # The white background decodes to tens of metres; silhouette pixels it covers take
    # the nearest figure depth.
    valid=depth<5
    return depth[tuple(nd.distance_transform_edt(~valid,return_distances=False,return_indices=True))],valid

def add_depth(root,rig,bounds):
    folder=root/'public/mesh'
    h,w=1536,1152
    depth,valid=_map(root/'assets/depth-raw.png')
    posed,posed_valid=_map(root/'assets/depth-apose-raw.png')
    limbs=render('armL','armR','handL','handR','palmL','palmR','fistL','fistR')[:,:,3]>16
    shared=valid&posed_valid&(render('body','apron','belt','face')[:,:,3]>16)&~nd.binary_dilation(limbs,iterations=20)
    depth=depth.copy();depth[limbs]=posed[limbs]+float(np.median(depth[shared]-posed[shared]))
    valid=valid&~limbs|limbs&posed_valid
    # The model tilts the figure like a floor (shins 25 cm behind the apron). Below the
    # chest, measure depth against a smoothed per-row reference down the middle of the
    # body; the head keeps its own relief against the chest.
    band=np.s_[600:,495:657]
    ref=np.array([np.median(r[m]) if m.any() else np.nan for r,m in zip(depth[band],valid[band])])
    known=~np.isnan(ref);ref=np.interp(np.arange(len(ref)),np.flatnonzero(known),ref[known])
    ref=np.r_[np.full(600,ref[0]),ref]
    z=SCALE*(nd.gaussian_filter1d(ref,90,mode='nearest')[:,None]-depth)
    def smooth(values,where,blur=BLUR):
        weight=nd.gaussian_filter(where.astype(float),blur)
        return nd.gaussian_filter(values*where,blur)/np.maximum(weight,1e-9)
    # Which layer is visible at each source pixel in the neutral pose, default variants.
    top=np.full((h,w),-1)
    for k,l in enumerate(rig['layers']):
        image=l.get('variants',{}).get(rig['defaults'].get(l['id'],''),l['image'])
        alpha=np.asarray(Image.open(folder/image).convert('RGBA'))[:,:,3]>127
        x,y,_,_=bounds(l);a=alpha[:h-y,:w-x]
        top[y:y+a.shape[0],x:x+a.shape[1]][a]=k
    everywhere=smooth(z,np.ones((h,w),bool))
    def at(field,px,py):return field[min(h-1,max(0,round(3*py))),min(w-1,max(0,round(3*px)))]
    # Layers that form one surface share a depth field, so their seams stay closed when
    # turning: attachments go with their base layer, and hair with the head.
    surface=[MERGE.get(l.get('group',l['id']),l.get('group',l['id'])) for l in rig['layers']]
    fields={}
    for k,l in enumerate(rig['layers']):
        # Loose curls keep the smoother depth: it holds them near the cheek they hang beside.
        blur=BLUR if l.get('strand') else SURFACE_BLUR.get(surface[k],BLUR)
        key=(surface[k],blur)
        if key not in fields:
            # Hidden underpainting takes the depth of the nearest pixel where the surface shows.
            visible=np.isin(top,[i for i,s in enumerate(surface) if s==key[0]])
            field=smooth(z,visible,blur)
            fields[key]=field[tuple(nd.distance_transform_edt(~visible,return_distances=False,return_indices=True))]
        for v in l['vertices']:v.append(round(float(at(fields[key],v[0],v[1])),2))
    rig['bones']=[(*b,round(float(at(everywhere,b[2],b[3])),2)) for b in rig['bones']]
