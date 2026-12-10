from pathlib import Path
import json
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
root=Path(__file__).resolve().parents[1]
out=root/'dist/mesh'
im=np.asarray(Image.open(root/'assets/character.png').convert('RGB'))
h,w=im.shape[:2]
# Work in reference coordinates at one third of the source image size.
def poly(points):
    mask=Image.new('L',(w,h))
    ImageDraw.Draw(mask).polygon([(int(3*x),int(3*y)) for x,y in points],fill=255)
    return np.asarray(mask)>0
light=im.min(axis=2)>230
bg=nd.binary_propagation(np.pad(np.ones((1,w),bool),((0,h-1),(0,0))),mask=light)
fg=~bg
layers={}
def part(name,points):
    layers[name]=poly(points)&fg
part('head',[(65,0),(305,0),(305,79),(254,89),(240,108),(235,121),(231,132),(226,131),(221,141),(214,148),(205,155),(204,165),(210,172),(209,180),(201,185),(184,186),(174,181),(174,173),(180,161),(179,155),(168,146),(161,138),(157,130),(153,131),(148,123),(148,115),(152,110),(151,96),(142,85),(130,78),(70,70)])
# The forelock/crown stays with the face; the two side curtains sit behind the body.
part('body',[(169,168),(179,162),(178,180),(189,187),(204,183),(204,164),(216,171),(225,175),(229,191),(229,221),(226,245),(225,255),(234,277),(241,305),(251,377),(237,385),(149,387),(131,375),(139,300),(146,280),(158,254),(155,241),(153,220),(154,193),(156,174)])
part('armL',[(157,173),(170,168),(164,182),(158,203),(154,217),(155,231),(150,249),(142,274),(135,299),(139,343),(109,346),(108,264),(123,215),(136,212),(140,193),(145,181)])
part('armR',[(213,169),(228,174),(240,183),(246,197),(249,211),(255,215),(270,258),(278,343),(246,345),(247,299),(237,266),(229,231),(229,216),(225,197),(220,181)])
part('legL',[(132,367),(193,377),(192,508),(127,508)])
part('legR',[(193,377),(245,367),(254,508),(193,508)])
# Partition visible pixels with apron in front of the tops of the trousers.
body=layers['body']
yy,xx=np.indices((h,w))
# Keep the dark ink along the hem with the apron when a thigh swings away.
beige=body&(im[:,:,0]>145)&(im[:,:,1]>115)&(yy>362*3)&(yy<384*3)
hem=nd.binary_dilation(beige,iterations=6)
body &= ((yy<365*3)|(im[:,:,0]>100)|hem)
order=['hair','legL','legR','body','armL','armR','head']
# Snap shoulder cuts to the painted sleeve/hair boundary. The nearest
# blue fabric or brown hair sample also assigns the dark outline between them.
red,green,blue=im.astype(float).transpose(2,0,1)
fabric=(blue>red+7)&(green>red+4)
haircolor=(red>blue+9)&(green<96)&(red<134)
near_fabric=nd.distance_transform_edt(~fabric)
near_hair=nd.distance_transform_edt(~haircolor)
for limb in ('armL','armR'):
    shoulder=(yy<210*3)&((xx<171*3) if limb=='armL' else (xx>213*3))
    layers[limb]&=~(shoulder&(near_hair+1<near_fabric))
    layers[limb]|=shoulder&(yy>171*3)&(near_fabric<5)&fg
layers['body'] &= ~((yy<210*3)&((xx<170*3)|(xx>215*3))&(near_hair+1<near_fabric))
claimed=np.zeros_like(fg)
for n in reversed(order[1:]):
    layers[n]&=~claimed
    claimed|=layers[n]
layers['hair']=fg&~claimed
# Assign stray lower silhouette pixels to the closest relevant garment.
stray=layers['hair']&(yy>206*3)
d=np.stack([nd.distance_transform_edt(~layers[n]) for n in order[1:-1]])
for i,n in enumerate(order[1:-1]): layers[n]|=stray&(d.argmin(axis=0)==i)
layers['hair'] &= ~stray
bones=[
 ('hip',None,192,278),('spine','hip',192,255),('neck','spine',192,161),
 ('upperL','spine',149,184),('lowerL','upperL',140,246),
 ('upperR','spine',235,184),('lowerR','upperR',244,246),
 ('thighL','hip',169,363),('shinL','thighL',170,414),
 ('thighR','hip',215,363),('shinR','thighR',214,414)]
names=['Задние волосы','Левая нога на экране','Правая нога на экране','Корпус и фартук','Левая рука на экране','Правая рука на экране','Лицо и передние волосы']
rig=dict(format='mesh-studio-1',width=384,height=512,bones=bones,layers=[])
def blend(y,center,r):
    t=float(np.clip((y-center+r)/(2*r),0,1))
    return t*t*(3-2*t)
def weights(n,y):
    if n in ('head','hair'): return [[2,1]]
    if n=='body': ids=[1,0]; t=blend(y,255,31)
    elif n.startswith('arm'):
        a=3 if n.endswith('L') else 5
        if y<206: ids=[1,a]; t=blend(y,177,16)
        else: ids=[a,a+1]; t=blend(y,246,18)
    else:
        a=7 if n.endswith('L') else 9
        if y<389: ids=[0,a]; t=blend(y,357,22)
        else: ids=[a,a+1]; t=blend(y,414,16)
    return [[i,round(v,6)] for i,v in zip(ids,[1-t,t]) if v>0]
for idx,n in enumerate(order):
    visible=layers[n]
    hidden=np.zeros_like(fg)
    if n=='hair':
        hidden=poly([(148,72),(223,70),(249,116),(240,169),(217,184),(164,184),(137,167),(130,122)])
    elif n=='body':
        hidden=poly([(147,182),(175,167),(208,166),(238,184),(231,211),(222,229),(160,229),(149,208)])
    elif n.startswith('leg'):
        x=169 if n.endswith('L') else 215
        hidden=poly([(x-17,351),(x+16,351),(x+15,386),(x-15,386)])
    # Underpainting uses only overlying opaque coverage, keeping the bind silhouette intact.
    cover=np.logical_or.reduce([layers[a] for a in order[idx+1:]]) if idx<6 else np.zeros_like(fg)
    hidden=(hidden|nd.binary_dilation(visible,iterations=6))&cover
    mask=visible|hidden
    ys,xs=np.where(mask)
    x0,y0,x1,y1=xs.min(),ys.min(),xs.max()+1,ys.max()+1
    sl=np.s_[y0:y1,x0:x1]
    # Extend interior colors underneath each overlapping edge.
    inner=nd.binary_erosion(visible[sl],iterations=5)
    indices=nd.distance_transform_edt(~inner,return_distances=False,return_indices=True)
    rgb=im[sl].copy()
    rgb[hidden[sl]]=rgb[tuple(indices)][hidden[sl]]
    rgba=np.dstack([rgb,mask[sl].astype('uint8')*255])
    Image.fromarray(rgba).save(out/'layers'/f'{n}.png')
    gx=np.linspace(x0/3,x1/3,max(3,int((x1-x0)/30)+1))
    gy=np.linspace(y0/3,y1/3,max(3,int((y1-y0)/26)+1))
    verts=[]; tris=[]; keys={}
    def vertex(i,j):
        if (i,j) not in keys:
            keys[i,j]=len(verts)
            verts.append([round(gx[i],5),round(gy[j],5),i/(len(gx)-1),j/(len(gy)-1),weights(n,gy[j])])
        return keys[i,j]
    for j in range(len(gy)-1):
        for i in range(len(gx)-1):
            if not mask[int(3*gy[j]):int(np.ceil(3*gy[j+1]))+1,int(3*gx[i]):int(np.ceil(3*gx[i+1]))+1].any(): continue
            a,b,c,e=vertex(i,j),vertex(i+1,j),vertex(i+1,j+1),vertex(i,j+1)
            tris.extend([[a,b,c],[a,c,e]])
    rig['layers'].append(dict(id=n,label=names[idx],image=f'layers/{n}.png',vertices=verts,triangles=tris))
(out/'rig.json').write_text(json.dumps(rig,ensure_ascii=False,separators=(',',':')))
from details import extend
extend(root,rig)
