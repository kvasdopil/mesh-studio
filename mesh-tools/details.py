"""Add articulated extremities and expression attachments to the source-pixel rig."""
import json, zipfile
from pathlib import Path
import numpy as np
from scipy import ndimage as nd
from PIL import Image
from xml.sax.saxutils import quoteattr
from parts_canvas import png, render
from limbs import joints, along
from lattice import hex_mesh

# The ankle joint, at the top of the shoe, and the radius (bind px) of the skin cap the trouser
# leg carries under the shoe, so a turned shoe uncovers ankle, not a gap.
ANKLE,CAP=460,8.5
def extend(root,rig):
    folder=root/'public/mesh'
    layers={l['id']:l for l in rig['layers']}
    bone_names=[b[0] for b in rig['bones']]
    def bone(name,parent,x,y):
        rig['bones'].append((name,parent,x,y));bone_names.append(name)
    def weight(n):return [[bone_names.index(n),1]]
    def mix(first,second,t):
        t=round(float(np.clip(t,0,1)),6)
        return [[bone_names.index(n),w] for n,w in [(first,1-t),(second,t)] if w>0]
    def smooth(v):return .5+.5*np.sin(np.clip(v,-1,1)*np.pi/2)
    def bounds(l):
        v=np.array([p[:2] for p in l['vertices']]);return np.round(3*np.r_[v.min(0),v.max(0)]).astype(int)
    def read(l):return np.array(Image.open(folder/l['image']).convert('RGBA'))
    def save(id,a):
        file='layers/'+id+'.png';Image.fromarray(np.uint8(a)).save(folder/file);return file
    def graphic(box,paths,transform=''):
        x,y,X,Y=box; width=3*(X-x);height=3*(Y-y)
        shapes=''.join('<path d='+quoteattr(d)+' fill="'+f+'" stroke="'+s+'" stroke-width="'+str(w)+'" stroke-linejoin="round" stroke-linecap="round"/>' for d,f,s,w in paths)
        svg=f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="{x} {y} {X-x} {Y-y}"><g transform="{transform}">{shapes}</g></svg>'
        return png(svg)
    def attachment(id,label,box,images,weights,spacing=3,**meta):
        union=np.maximum.reduce([a[:,:,3] for a in images.values()])
        v,tri=hex_mesh(box,spacing,union,weights)
        variants={k:save(id+'-'+k,img) for k,img in images.items()}
        l=dict(id=id,label=label,image=next(iter(variants.values())),variants=variants,vertices=v,triangles=tri,**meta)
        rig['layers'].append(l);return l
    def extract(img,l,box):
        x,y,X,Y=[3*n for n in box];ox,oy,_,_=bounds(l)
        result=np.zeros((Y-y,X-x,4),np.uint8)
        a,b=max(x,ox),max(y,oy);c,d=min(X,ox+img.shape[1]),min(Y,oy+img.shape[0])
        result[b-y:d-y,a-x:c-x]=img[b-oy:d-oy,a-ox:c-ox]
        return result
    # The skull turns on its own bone; the neck bends between it and the chest, and the
    # base of the neck stays on the torso.
    bone('head','neck',192,150)
    for v in layers['head']['vertices']:
        v[4]=mix('head','neck',smooth((v[1]-151)/6)) if v[1]<160 else mix('neck','chest',smooth((v[1]-180)/7))
    # The fringe swings on its own bone from the parting: hair-coloured head vertices between
    # the headband and the brows, fading in below the band so the band stays on the head.
    bone('bangs','head',192,72)
    hairy=nd.uniform_filter((render('bangs')[:,:,3]>127).astype(float),21)
    band=nd.uniform_filter((render('hairband')[:,:,3]>127).astype(float),33)
    for v in layers['head']['vertices']:
        x,y=v[0],v[1]
        if not (66<y<112 and abs(x-192)<58):continue
        share=hairy[min(int(3*y),hairy.shape[0]-1),min(int(3*x),hairy.shape[1]-1)]
        near_band=band[min(int(3*y),band.shape[0]-1),min(int(3*x),band.shape[1]-1)]
        t=float(np.clip(share*1.4,0,1)*np.clip(1-4*near_band,0,1))*smooth((y-76)/8)*smooth((108-y)/6)*smooth((58-abs(x-192))/10)
        if t>0.02:v[4]=mix('head','bangs',t)
    for side in ['L','R']:
        left=side=='L';side_name='Left' if left else 'Right'
        ankle=170 if left else 214
        toe=154 if left else 230; direction=-1 if left else 1
        for n,p,x,y in [('foot','shin',ankle,ANKLE),('toe','foot',toe,483),('wrist','lower',*joints(side)['wrist'])]:
            bone(n+side,p+side,x,y)
        # The hand and its gestures are whole parts drawn on the A-pose wrist; the forearm blends into it.
        pictures={'original':render('hand'+side),'palm':render('palm'+side),'fist':render('fist'+side)}
        ys,xs=np.nonzero(np.maximum.reduce([p[:,:,3] for p in pictures.values()]))
        box=(int(xs.min()//3),int(ys.min()//3),int(xs.max()//3+1),int(ys.max()//3+1))
        def hand_weights(x,y,side=side):return mix('lower'+side,'wrist'+side,smooth(along(side,x,y,'wrist','elbow')/6))
        for v in layers['arm'+side]['vertices']:
            if along(side,v[0],v[1],'wrist','elbow')>-9:v[4]=hand_weights(v[0],v[1])
        attachment('hand'+side,side_name+' hand',box,{k:p[box[1]*3:box[3]*3,box[0]*3:box[2]*3] for k,p in pictures.items()},
                   hand_weights,2.6,group='arm'+side)
        part,base,box,cut='shoe','leg',(ankle-34,454,ankle+34,500),459
        layer=layers[base+side];pixels=read(layer);ox,oy,_,_=bounds(layer)
        original=extract(pixels,layer,box)
        # A short common band carries the same blended weights on both sides of each seam.
        original[:(cut-box[1])*3,:,3]=0
        # The trouser leg and its ankle are rigid on the shin and the shoe rigid on the foot,
        # like the thigh and shin at the knee: the leg ends in a round cap of skin under the shoe.
        # Its colour is the ankle's own, the skin between the trouser hem and the shoe.
        band=pixels[(cut-7)*3-oy:cut*3-oy];bare=(band[:,:,3]>200)&(band[:,:,0]>150)
        tone=np.median(band[bare][:,:3],0) if bare.any() else np.array([230,140,107])
        py,px=np.indices(pixels.shape[:2]);py=(py+oy)/3;px=(px+ox)/3
        columns=px[(cut-7)*3-oy:cut*3-oy][bare]
        middle=float(columns.mean()) if len(columns) else ankle
        under=(py>cut)&((px-middle)**2+(py-cut)**2<CAP*CAP)
        pixels[(py>=cut+1)&~under,3]=0
        pixels[under]=[*tone.astype(np.uint8),255]
        save(layer['id'],pixels)
        images={'side':original}
        tr=f'translate({ankle} 462) scale({1 if left else -1} 1)'
        front=[('M -8 0 Q -5 -3 0 0 Q 4 2 8 -1 Q 10 2 10 10 C 11 16 14 21 14 28 Q 14 35 8 37 Q 0 40 -9 37 Q -15 35 -15 29 Q -15 23 -11 12 Z','#976540','#33231c',1.2),('M -14 29 Q -4 36 9 32 Q 12 31 14 28 L 13 34 Q 10 39 0 39 Q -12 39 -14 34 Z','#c39871','#432e23',.85),('M -7 1 Q 0 6 7 1 L 7 8 Q 0 12 -8 7 Z','#68412e','#442c20',.75),('M -10 23 Q -7 17 -3 17 M -9 26 Q -7 24 -5 24','none','#b98860',1.3)]
        shoe=graphic(box,front,tr)
        # Keep the original ankle skin beneath the new tongue.
        skinband=original.copy();skinband[(465-box[1])*3:,:,3]=0
        xs=np.arange(skinband.shape[1])/3+box[0]
        skinband[:,abs(xs-ankle)>8,3]=0
        images['front']=np.array(Image.alpha_composite(Image.fromarray(skinband),Image.fromarray(shoe)))
        def shoe_weights(x,y,front=False):
            foot=1.0
            ahead=y-483 if front else direction*(x-toe)*.57+(y-483)*.82
            tip=np.clip(.5+ahead/54,0,1)*np.clip((y-458)/13,0,1)
            return [[bone_names.index(b+side),float(w)] for b,w in
                    [('shin',1-foot),('foot',foot*(1-tip)),('toe',foot*tip)] if w>0]
        item=attachment(part+side,side_name+' shoe',box,images,shoe_weights,2.6,group=base+side)
        item['frontWeights']=[shoe_weights(v[0],v[1],True) for v in item['vertices']]
        layer['frontWeights']=[v[4] for v in layer['vertices']]
        layer['shoeSide']=side
        item['variantTriangles']={}
        for variant,pic in images.items():
            indices=[]
            for tri in item['triangles']:
                uv=np.array([item['vertices'][i][2:4] for i in tri])*[pic.shape[1],pic.shape[0]]
                a,b=uv.min(0).astype(int);c,d=np.ceil(uv.max(0)).astype(int)
                if pic[b:d,a:c,3].any():indices.append(tri)
            item['variantTriangles'][variant]=indices
        item['frontPivot']=[ankle,483]
    # The face features are parts of their own; the head layer is the bare face under them.
    def part(name,box):
        x,y,X,Y=box;return render(name)[y*3:Y*3,x*3:X*3]
    for side in ['L','R']:
        left=side=='L';sgn=1 if left else -1;side_name='Left' if left else 'Right'
        bx=172.4 if left else 211.8;ex=173.3 if left else 210.9;px=175.4 if left else 208.6
        for n,x,y,parent in [('brow',bx,100,'head'),('lid',ex,115,'head'),('pupil',px,116.65,'lid'+side)]:
            bone(n+side,parent,x,y)
        box=(160 if left else 199,95,185 if left else 224,107)
        attachment('brow'+side,side_name+' brow',box,{'original':part('brow'+side,box)},lambda x,y:weight('brow'+side),4,group='head',face=True)
        box=(159 if left else 199,105,185 if left else 225,124)
        trans=f'translate({ex} 115) scale({sgn} 1)'
        # The open lid is the eye white; its outline is the opening that clips the moving iris.
        blank=part('white'+side,box);aperture=blank[:,:,3]>127
        lower=graphic(box,[('M -9 -1.6 Q -7 1.6 -5 2.2 C -1 5.4 3.9 5.4 8 1.4 Q 4.1 6.4 -1 5.3 Q -5.8 5 -8 2 L -10 1.4 L -7.7 1.6 Z','#40271e','none',0),('M -5 5.5 Q .4 8.1 5 5.8','none','#d19172',.5)],trans)
        tight=graphic(box,[('M -8 -2.5 Q -5.5 -2.1 5.2 1.4 Q -.3 2.1 -6.8 5.1 L -6.3 3.3 L .2 1.4 Q -5.6 .1 -8 -1.2 Z','#43251d','#43251d',.55),('M -10 .5 L -7.5 1.3 M -7 6 Q -4 4.1 -2.8 4.1','none','#cc8168',.65)],trans)
        lid=attachment('lid'+side,side_name+' eyelid',box,{'open':blank,'closed':lower,'tight':tight},lambda x,y:weight('lid'+side),3,group='head',face=True)
        alpha=np.zeros_like(blank);alpha[:,:,:3]=255;alpha[:,:,3]=aperture*255
        lid['aperture']=save('aperture'+side,alpha)
        attachment('pupil'+side,side_name+' pupil',box,{'original':part('iris'+side,box)},lambda x,y:weight('pupil'+side),2,group='head',face=True,openOnly=side)
        attachment('rim'+side,side_name+' eye outline',box,{'original':part('lash'+side,box)},lambda x,y:weight('lid'+side),3,group='head',face=True,openOnly=side)
    bone('jaw','head',192,136)
    box=(174,133,210,151)
    lips=graphic(box,[('M 179 139 Q 184 137.8 189 137.3 Q 191 136.9 192 138 Q 194 136.9 196 137.6 L 205 139 Q 200 143.5 192 144 Q 185 143.7 179 139 Z','#d98171','none',0),('M 179 139 Q 185 139.4 191 139.7 Q 197 140.3 205 139','none','#773f37',.75)])
    oh=graphic(box,[('M 186 141 C 186 134 197 133 198 140 C 199 150 186.5 151 186 141 Z','#dd8471','#a75549',.7),('M 188.5 141 C 188.1 136.4 195.3 136.5 195.8 141 C 196 147.5 189 148 188.5 141 Z','#542724','none',0),('M 189.7 144 Q 192 142.7 194.7 144 Q 192 147.7 189.7 144 Z','#c7746a','none',0)])
    attachment('mouth','Lips',box,{'smile':part('mouth',box),'closed':lips,'oh':oh},lambda x,y:weight('jaw'),3,group='head',face=True)
    # Preserve the original arm/leg ordering underneath the apron and head.
    for side in 'LR':
        for id,base in [('hand','arm'),('shoe','leg')]:
            item=next(l for l in rig['layers'] if l['id']==id+side);rig['layers'].remove(item)
            rig['layers'].insert(rig['layers'].index(layers[base+side])+1,item)
    from hair import build_hair
    build_hair(rig,layers,read,save,bounds,attachment,bone,mix,smooth)
    from belt import build_ties
    build_ties(rig,layers,read,save,bounds,attachment,bone,mix,smooth)
    rig['format']='mesh-studio-4'
    rig['controlDefaults']={'jaw':65}
    rig['defaults']={k+s:v for s in 'LR' for k,v in [('shoe','side'),('hand','original'),('lid','open')]}|{'mouth':'smile'}
    from depth import add_depth
    add_depth(root,rig,bounds)
    (folder/'rig.json').write_text(json.dumps(rig,ensure_ascii=False,separators=(',',':')))
    with zipfile.ZipFile(folder/'character.zip','w',zipfile.ZIP_DEFLATED) as z:
        for p in [folder/'rig.json',folder/'README.txt',*sorted((folder/'layers').glob('*.png')) ]:
            entry=zipfile.ZipInfo(p.relative_to(folder).as_posix())
            entry.compress_type=zipfile.ZIP_DEFLATED
            entry.external_attr=0o100644<<16
            z.writestr(entry,p.read_bytes())
