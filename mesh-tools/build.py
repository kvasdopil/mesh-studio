from pathlib import Path
import json
import numpy as np
from PIL import Image
from parts_canvas import render
from limbs import joints, along
from lattice import hex_mesh
root=Path(__file__).resolve().parents[1]
out=root/'public/mesh'
h,w=1536,1152
yy,xx=np.indices((h,w))
# Each layer is drawn from whole parts of the vector character (assets/character-parts.svg), so a
# pose uncovers drawn art, not a guess. Back to front; the arms (and hands) lie under the shirt
# and the apron, so an arm brought in passes behind her body. The arms are
# bound in the A-pose they were drawn in (limbs.py); the rig's rest angles hang them down. The hands
# are added by details.py.
order=['hair','legL','legR','armL','armR','shirt','body','head']
PARTS={'hair':['backhair'],'legL':['legL','footL'],'legR':['legR','footR'],'shirt':['body'],
       'armL':['armL'],'armR':['armR'],'body':['apron','belt'],'head':['face','bangs']}
L,R=joints('L'),joints('R')
# Each collarbone turns about the spine at the base of the neck and carries its arm, so the two
# shoulders swing as one line about the spine, and a raised arm lifts its shoulder (the rig's
# `drivers` shrug it as the upper arm rises past SHRUG degrees; the share keeps the shoulder's
# travel as it was with the old, shorter collarbones pivoting 16 px out).
CLAVICLE={'L':(192,174),'R':(192,174)}
SHRUG,SHRUG_SHARE=50,0.16
# The legs turn high under the shirt's hem at HIP_JOINT, so a raised thigh's outer corner slides
# under the shirt and the hip's outline runs straight into it; the knees sit about halfway to the
# ankles (details.py, y 460), the thigh a little longer than the shin.
HIP_JOINT,KNEE=292,381
# A thigh hands over from the hips to its own bone across a band (centre, half-width in bind px):
# narrow on its outer side, just under the hem, where a leg swung out squeezes the hip (a wide
# blend there would dent it), and wide towards the crotch, where the inner thigh stretches.
HIP_BLEND,HIP_SOFT=297,8
CROTCH_BLEND,CROTCH_SOFT=318,22
# The back bends at two joints, the waist (spine, blending over WAIST±WAIST_SOFT) and below the
# ribs (chest, over CHEST±CHEST_SOFT), so a lean curves; the collarbones and neck hang from the chest.
WAIST,WAIST_SOFT=255,31
CHEST,CHEST_SOFT=212,20
bones=[
 ('hip',None,192,278),('spine','hip',192,255),('chest','spine',192,CHEST),('neck','chest',192,161),
 ('clavicleL','chest',*CLAVICLE['L']),('upperL','clavicleL',*L['shoulder']),('lowerL','upperL',*L['elbow']),
 ('clavicleR','chest',*CLAVICLE['R']),('upperR','clavicleR',*R['shoulder']),('lowerR','upperR',*R['elbow']),
 ('thighL','hip',171,HIP_JOINT),('shinL','thighL',170,KNEE),
 ('thighR','hip',213,HIP_JOINT),('shinR','thighR',214,KNEE)]
names=['Back hair','Left leg','Right leg','Left arm','Right arm','Shirt','Apron','Face and front hair']
rig=dict(format='mesh-studio-1',width=384,height=512,bones=bones,layers=[],rest={**L['rest'],**R['rest']},
         drivers={'clavicleL':['upperL',SHRUG_SHARE,SHRUG],'clavicleR':['upperR',SHRUG_SHARE,-SHRUG]})
B={b[0]:i for i,b in enumerate(bones)}
def blend(y,center,r):
    t=float(np.clip((y-center+r)/(2*r),0,1))
    return t*t*(3-2*t)
def weights(n,x,y):
    if n in ('head','hair'): return [[B['neck'],1]]
    if n=='shirt' and y<215:
        # The shirt's shoulders, from the base of the neck out to the sleeve, go with the collarbone.
        side='L' if x<192 else 'R';cx=CLAVICLE[side][0];sx=(L if side=='L' else R)['shoulder'][0]
        t=float(np.clip((x-cx)/(sx-cx),0,1))*(1-blend(y,205,10))
        ids=[B['chest'],B['clavicle'+side]]
    elif n in ('body','shirt'):
        # Rounded so the three still sum to exactly one.
        hip=round(blend(y,WAIST,WAIST_SOFT),6); chest=round((1-blend(y,CHEST,CHEST_SOFT))*(1-hip),6)
        return [[i,v] for i,v in [(B['chest'],chest),(B['spine'],round(1-hip-chest,6)),(B['hip'],hip)] if v>0]
    elif n.startswith('arm'):
        # The sleeve lies over the shirt and turns whole with the arm: its round cap is the joint.
        # Upper arm and forearm blend across the elbow, along the arm.
        ids=[B['upper'+n[-1]],B['lower'+n[-1]]]; t=blend(along(n[-1],x,y,'elbow','shoulder'),0,18)
    else: raise ValueError(n)  # legs: see the thigh and shin pieces below
    return [[i,round(v,6)] for i,v in zip(ids,[1-t,t]) if v>0]
INK=(43,24,20)  # the illustration's outline colour
def emit(id,label,piece,colours,alpha,weightfn,**meta):
    """Save one layer: its pixels cropped to the piece, and a hexagonal mesh over them."""
    ys,xs=np.where(piece)
    x0,y0,x1,y1=xs.min(),ys.min(),xs.max()+1,ys.max()+1
    sl=np.s_[y0:y1,x0:x1]
    Image.fromarray(np.dstack([colours[sl],np.where(piece[sl],alpha[sl],0).astype('uint8')])).save(out/'layers'/f'{id}.png')
    # The head turns and nods in depth, so its cheeks and chin need a finer mesh.
    step=5 if id=='head' else 10
    verts,tris=hex_mesh((x0/3,y0/3,x1/3,y1/3),step,piece[sl],weightfn)
    rig['layers'].append(dict(id=id,label=label,image=f'layers/{id}.png',vertices=verts,triangles=tris,**meta))
for idx,n in enumerate(order):
    picture=render(*PARTS[n])
    alpha=picture[:,:,3]
    mask=alpha>=16
    full=picture[:,:,:3].copy()
    if n.startswith('leg'):
        # Rigid thigh and shin pieces with round caps at the knee, so a bent knee stays round:
        # the thigh's cap, behind, has an ink arc; the shin's cap lies on top of the thigh.
        side=n[-1]; kx,ky=(170 if side=='L' else 214),KNEE
        row=np.nonzero(mask[ky*3])[0]; r=float(np.clip((row.max()-row.min())/6,9,16)) if len(row) else 12
        disc=(xx/3-kx)**2+(yy/3-ky)**2<r*r
        thigh=mask&((yy<ky*3)|disc); shin=mask&((yy>=ky*3)|disc)
        arc=thigh&(yy>=ky*3)&~((xx/3-kx)**2+(yy/3-ky)**2<(r-4/3)**2)
        cap=full.copy(); cap[arc]=INK
        a=B['thigh'+side]
        cols=np.nonzero(mask[HIP_BLEND*3+3*HIP_SOFT])[0]
        outer,inner=(cols.min()/3,192.0) if side=='L' else (cols.max()/3,192.0)
        def thigh_weights(x,y,a=a,outer=outer,inner=inner):
            s=float(np.clip((x-outer)/(inner-outer),0,1))
            t=blend(y,HIP_BLEND+s*(CROTCH_BLEND-HIP_BLEND),HIP_SOFT+s*(CROTCH_SOFT-HIP_SOFT))
            return [[i,round(v,6)] for i,v in [(B['hip'],1-t),(a,t)] if v>0]
        emit('thigh'+side,('Left' if side=='L' else 'Right')+' thigh',thigh,cap,alpha,thigh_weights,group=n)
        emit(n,names[idx],shin,full,alpha,lambda x,y:[[B['shin'+side],1]])
    else:
        # The shirt stands on its own, so the apron can be hidden over it.
        emit(n,names[idx],mask,full,alpha,lambda x,y:weights(n,x,y))
    if n=='shirt':
        # The neck is drawn with the shirt: it bends with the neck bone, fading into the collar.
        for v in rig['layers'][-1]['vertices']:
            x,y=v[0],v[1]
            share=(1-blend(y,168,6))*float(np.clip((24-abs(x-192))/6,0,1))
            if share>0:v[4]=[[i,round(t,6)] for i,t in [(B['neck'],share),(B['chest'],1-share)] if t>0]
(out/'rig.json').write_text(json.dumps(rig,ensure_ascii=False,separators=(',',':')))
from details import extend
extend(root,rig)
# The behaviour's poses are solved for the new rig ahead of time (src/lib/character/poseTables.ts).
import subprocess
subprocess.run(['node','mesh-tools/poses.ts'],cwd=root,check=True)
