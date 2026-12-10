"""Add articulated extremities and expression attachments to the source-pixel rig."""
import json, zipfile, io, subprocess
from pathlib import Path
import numpy as np
from scipy import ndimage as nd
from PIL import Image
from xml.sax.saxutils import quoteattr

def extend(root,rig):
    folder=root/'dist/mesh'
    raw=np.array(Image.open(root/'assets/character.png').convert('RGB'))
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
        # Inkscape; assets are fully local, baked PNGs.
        result=subprocess.run(['inkscape','--pipe','--export-type=png','--export-filename=-'],input=svg.encode(),stdout=subprocess.PIPE,check=True)
        return np.array(Image.open(io.BytesIO(result.stdout)).convert('RGBA'))
    def attachment(id,label,box,images,weights,spacing=3,**meta):
        x,y,X,Y=box;cols=max(1,int(np.ceil((X-x)/spacing)));rows=max(1,int(np.ceil((Y-y)/spacing)))
        union=np.maximum.reduce([a[:,:,3] for a in images.values()])
        v=[];tri=[];lookup={}
        def point(i,j):
            if (i,j) not in lookup:
                px=x+(X-x)*i/cols;py=y+(Y-y)*j/rows
                lookup[i,j]=len(v);v.append([px,py,i/cols,j/rows,weights(px,py)])
            return lookup[i,j]
        for j in range(rows):
            for i in range(cols):
                if not union[int(j*union.shape[0]/rows):int(np.ceil((j+1)*union.shape[0]/rows)),int(i*union.shape[1]/cols):int(np.ceil((i+1)*union.shape[1]/cols))].any():continue
                a,b,c,d=point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1)
                tri.extend([[a,b,c],[a,c,d]])
        variants={k:save(id+'-'+k,img) for k,img in images.items()}
        l=dict(id=id,label=label,image=next(iter(variants.values())),variants=variants,vertices=v,triangles=tri,**meta)
        rig['layers'].append(l);return l
    def extract(img,l,box):
        x,y,X,Y=[3*n for n in box];ox,oy,_,_=bounds(l)
        result=np.zeros((Y-y,X-x,4),np.uint8)
        a,b=max(x,ox),max(y,oy);c,d=min(X,ox+img.shape[1]),min(Y,oy+img.shape[0])
        result[b-y:d-y,a-x:c-x]=img[b-oy:d-oy,a-ox:c-ox]
        return result
    for side in ['L','R']:
        left=side=='L';side_name='слева' if left else 'справа'
        # Reference outlines for the opposite hand use its own wrist anchor.
        wrist=129 if left else 255;ankle=170 if left else 214
        toe=154 if left else 230; direction=-1 if left else 1
        for n,p,x,y in [('foot','shin',ankle,462),('toe','foot',toe,483),('wrist','lower',wrist,300)]:
            bone(n+side,p+side,x,y)
        skin='#fac396';shade='#dd926d';ink='#41291f'
        for part,base,box,cut in [('hand','arm',(wrist-22,295,wrist+22,341),300),('shoe','leg',(ankle-34,454,ankle+34,500),459)]:
            layer=layers[base+side];pixels=read(layer);ox,oy,_,_=bounds(layer)
            original=extract(pixels,layer,box)
            # A short common band carries the same blended weights on both sides of each seam.
            original[:(cut-box[1])*3,:,3]=0
            pixels[(cut+1)*3-oy:,:,3]=0;save(layer['id'],pixels)
            images={'original' if part=='hand' else 'side':original}
            if part=='hand':
                transform=f'translate({wrist} 300) scale({1 if left else -1} 1)'
                open_hand=[('M -5 -1 Q -6 3 -7 7 L -13 17 Q -15 20 -13 21 Q -11 22 -6 16 L -8 28 Q -8.5 31 -6.6 31 Q -5 31 -4 28 L -2 19 L -3 34 Q -3 37 -1 37 Q 1 37 1 34 L 2 20 L 3 32 Q 3.5 35 5.3 34 Q 7 34 6 31 L 5 19 L 8 28 Q 9 30 10.4 29 Q 12 28 11 25 L 8 13 Q 7 10 5 6 L 5 -1 Z',skin,ink,.95),('M -5 14 Q -1 11 3 14 M -4 18 Q -2 16 1 16 M 4 6 Q 2 8 3 10','none',shade,.65)]
                fist=[('M -5 -1 Q -6 3 -7 6 Q -12 9 -11 15 Q -10 19 -7 20 Q -5 23 -2 21 Q 1 24 4 21 Q 8 22 10 18 Q 13 13 10 9 Q 8 6 5 4 L 5 -1 Z',skin,ink,1),('M -10 13 Q -8 9 -5 11 L 0 15 Q 2 17 1 18 Q 0 20 -2 19 L -6 16','none',ink,.8),('M -6 20 L -5 17 M 0 21 L 2 18 M 5 20 L 7 16','none',shade,.9)]
                images.update(palm=graphic(box,open_hand,transform),fist=graphic(box,fist,transform))
                def weights(x,y):return mix('lower'+side,'wrist'+side,smooth((y-300)/6))
            else:
                tr=f'translate({ankle} 462) scale({1 if left else -1} 1)'
                front=[('M -8 0 Q -5 -3 0 0 Q 4 2 8 -1 Q 10 2 10 10 C 11 16 14 21 14 28 Q 14 35 8 37 Q 0 40 -9 37 Q -15 35 -15 29 Q -15 23 -11 12 Z','#976540','#33231c',1.2),('M -14 29 Q -4 36 9 32 Q 12 31 14 28 L 13 34 Q 10 39 0 39 Q -12 39 -14 34 Z','#c39871','#432e23',.85),('M -7 1 Q 0 6 7 1 L 7 8 Q 0 12 -8 7 Z','#68412e','#442c20',.75),('M -10 23 Q -7 17 -3 17 M -9 26 Q -7 24 -5 24','none','#b98860',1.3)]
                shoe=graphic(box,front,tr)
                # Keep the original ankle skin beneath the new tongue.
                skinband=original.copy();skinband[(465-box[1])*3:,:,3]=0
                xs=np.arange(skinband.shape[1])/3+box[0]
                skinband[:,abs(xs-ankle)>8,3]=0
                images['front']=np.array(Image.alpha_composite(Image.fromarray(skinband),Image.fromarray(shoe)))
                def weights(x,y):
                    if y<470:return mix('shin'+side,'foot'+side,smooth((y-462)/8))
                    return mix('foot'+side,'toe'+side,smooth((direction*(x-toe)*.57+(y-483)*.82)/13))
                def shoe_weights(x,y,front=False):
                    foot=np.clip(.5+(y-462)/46,0,1)
                    along=y-483 if front else direction*(x-toe)*.57+(y-483)*.82
                    tip=np.clip(.5+along/54,0,1)*np.clip((y-458)/13,0,1)
                    return [[bone_names.index(b+side),float(w)] for b,w in
                            [('shin',1-foot),('foot',foot*(1-tip)),('toe',foot*tip)] if w>0]
                weights=shoe_weights
            for v in layer['vertices']:
                if v[1]>(cut-21 if part=='shoe' else cut-9):v[4]=weights(v[0],v[1])
            item=attachment(part+side,('Кисть ' if part=='hand' else 'Обувь ')+side_name,box,images,weights,2.6,group=base+side)
            if part=='shoe':
                item['frontWeights']=[shoe_weights(v[0],v[1],True) for v in item['vertices']]
                layer['frontWeights']=[shoe_weights(v[0],v[1],True) if v[1]>cut-21 else v[4] for v in layer['vertices']]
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
        # A stitched shoulder cap follows the torso underneath the sleeve.
        # Its bind silhouette lies completely within the original garment.
        box=(138 if left else 218,177,168 if left else 248,224)
        base=layers['arm'+side]; patch=extract(read(base),base,box)
        rows,cols=np.indices(patch.shape[:2]);xx=box[0]+cols/3;yy=box[1]+rows/3
        center=154 if left else 230
        cap=(((xx-center)/12)**2+((yy-198)/19)**2<1)&(patch[:,:,3]>0)
        # Sample the inner shirt, extending the weave toward the underarm.
        rgb=np.array([153,183,192])[None,None,:]-(np.clip((yy-183)/36,0,1)*12)[:,:,None]
        patch[:,:,:3]=rgb.astype(np.uint8);patch[:,:,3]=cap*255
        caplayer=attachment('shoulderCap'+side,'Подкладка плеча '+side_name,box,{'base':patch},lambda x,y:weight('spine'),4,group='body')
        rig['layers'].remove(caplayer);rig['layers'].insert(rig['layers'].index(layers['body']),caplayer)
    # Decompose the original head at its full native resolution.
    head=layers['head'];face=read(head);hx,hy,_,_=bounds(head)
    def skinfill(box,mask):
        x,y,X,Y=[v*3 for v in box]
        patch=face[y-hy:Y-hy,x-hx:X-hx]
        src=patch.copy();clean=src[:,:,:3].astype(float)
        nearest=nd.distance_transform_edt(mask,return_distances=False,return_indices=True)
        clean[mask]=clean[tuple(nearest)][mask]
        for _ in range(100):
            blurred=nd.gaussian_filter(clean,(1.8,1.8,0));clean[mask]=blurred[mask]
        patch[:,:,:3]=np.uint8(clean)
        return src
    def native(box):x,y,X,Y=box;return raw[y*3:Y*3,x*3:X*3]
    def ellipse(box,cx,cy,rx,ry):
        y,x=np.indices(((box[3]-box[1])*3,(box[2]-box[0])*3));return (((x+.5)/3+box[0]-cx)/rx)**2+(((y+.5)/3+box[1]-cy)/ry)**2<1
    for side in ['L','R']:
        left=side=='L';sgn=1 if left else -1;side_name='слева' if left else 'справа'
        bx=172.4 if left else 211.8;ex=173.3 if left else 210.9;px=175.4 if left else 208.6
        for n,x,y,parent in [('brow',bx,100,'neck'),('lid',ex,115,'neck'),('pupil',px,116.65,'lid'+side)]:
            bone(n+side,parent,x,y)
        box=(160 if left else 199,95,185 if left else 224,106)
        # Isolate dark brow and antialias fringe against the surrounding skin.
        col=native(box);components,_=nd.label(col[:,:,1]<137)
        component=components[int((100-box[1])*3),int((bx-box[0])*3)]
        mask=components==component
        if not left:mask|=(col[:,:,1]<145)&ellipse(box,201,101,1.1,2.7)
        mask=nd.binary_dilation(mask,iterations=3)
        src=skinfill(box,mask);src[:,:,3]=mask*255
        attachment('brow'+side,'Бровь '+side_name,box,{'original':src},lambda x,y:weight('brow'+side),4,group='head',face=True)
        box=(160 if left else 200,105,185 if left else 225,124)
        # Each opening follows the native eyelid silhouette. Use the same aperture
        # to clip the moving iris and to restore the eyelid contour above it.
        x,y,X,Y=box; ex0=ex
        trans=f'translate({ex0} 115) scale({sgn} 1)'
        col=native(box)
        # Recover the iris and its highlights as one connected island. Reconstruct
        # the opening from the two sclera crescents, rather than an assumed ellipse.
        components,_=nd.label(col[:,:,1]<139)
        irisid=components[int((117-y)*3),int((px-x)*3)]
        pupil_mask=nd.binary_fill_holes(components==irisid)
        pupil_mask=nd.binary_dilation(pupil_mask,iterations=1)
        pupil_mask &= ellipse(box,px,116.55,5.25,5.35)
        spread=col.max(2).astype(float)-col.min(2)
        sclera=(col.min(2)>154)&(spread<46)&ellipse(box,ex,116.2,9.4,6.9)
        aperture=nd.binary_fill_holes(nd.binary_closing(sclera|pupil_mask,iterations=1))
        mask=ellipse(box,ex,114.9,12.2,8.3)|nd.binary_dilation(aperture,iterations=3)
        src=skinfill(box,mask);src[:,:,3]=mask*255
        blank=src.copy();blank[aperture,:3]=[254,251,248]
        iris=src.copy();iris[:,:,3]=pupil_mask*255
        rim=src.copy();rim[aperture,3]=0
        lower=graphic(box,[('M -9 -1.6 Q -7 1.6 -5 2.2 C -1 5.4 3.9 5.4 8 1.4 Q 4.1 6.4 -1 5.3 Q -5.8 5 -8 2 L -10 1.4 L -7.7 1.6 Z','#40271e','none',0),('M -5 5.5 Q .4 8.1 5 5.8','none','#d19172',.5)],trans)
        tight=graphic(box,[('M -8 -2.5 Q -5.5 -2.1 5.2 1.4 Q -.3 2.1 -6.8 5.1 L -6.3 3.3 L .2 1.4 Q -5.6 .1 -8 -1.2 Z','#43251d','#43251d',.55),('M -10 .5 L -7.5 1.3 M -7 6 Q -4 4.1 -2.8 4.1','none','#cc8168',.65)],trans)
        lid=attachment('lid'+side,'Веко '+side_name,box,{'open':blank,'closed':lower,'tight':tight},lambda x,y:weight('lid'+side),3,group='head',face=True)
        alpha=np.zeros_like(src);alpha[:,:,:3]=255;alpha[:,:,3]=aperture*255
        lid['aperture']=save('aperture'+side,alpha)
        attachment('pupil'+side,'Зрачок '+side_name,box,{'original':iris},lambda x,y:weight('pupil'+side),2,group='head',face=True,openOnly=side)
        attachment('rim'+side,'Контур глаза '+side_name,box,{'original':rim},lambda x,y:weight('lid'+side),3,group='head',face=True,openOnly=side)
    bone('jaw','neck',192,136)
    box=(174,133,210,151)
    mask=ellipse(box,192,141,16.8,8.7)|ellipse(box,192,137.2,15.8,3.3);src=skinfill(box,mask);src[:,:,3]=mask*255
    lips=graphic(box,[('M 179 139 Q 184 137.8 189 137.3 Q 191 136.9 192 138 Q 194 136.9 196 137.6 L 205 139 Q 200 143.5 192 144 Q 185 143.7 179 139 Z','#d98171','none',0),('M 179 139 Q 185 139.4 191 139.7 Q 197 140.3 205 139','none','#773f37',.75)])
    oh=graphic(box,[('M 186 141 C 186 134 197 133 198 140 C 199 150 186.5 151 186 141 Z','#dd8471','#a75549',.7),('M 188.5 141 C 188.1 136.4 195.3 136.5 195.8 141 C 196 147.5 189 148 188.5 141 Z','#542724','none',0),('M 189.7 144 Q 192 142.7 194.7 144 Q 192 147.7 189.7 144 Z','#c7746a','none',0)])
    attachment('mouth','Губы',box,{'smile':src,'closed':lips,'oh':oh},lambda x,y:weight('jaw'),3,group='head',face=True)
    save('head',face)
    # Preserve the original arm/leg ordering underneath the apron and head.
    for side in 'LR':
        for id,base in [('hand','arm'),('shoe','leg')]:
            item=next(l for l in rig['layers'] if l['id']==id+side);rig['layers'].remove(item)
            rig['layers'].insert(rig['layers'].index(layers[base+side])+1,item)
    from hair import build_hair
    build_hair(rig,layers,read,save,bounds,attachment,bone,mix,smooth)
    rig['format']='mesh-studio-3'
    rig['controlDefaults']={'jaw':65}
    rig['defaults']={k+s:v for s in 'LR' for k,v in [('shoe','side'),('hand','original'),('lid','open')]}|{'mouth':'smile'}
    (folder/'rig.json').write_text(json.dumps(rig,ensure_ascii=False,separators=(',',':')))
    with zipfile.ZipFile(folder/'character.zip','w',zipfile.ZIP_DEFLATED) as z:
        for p in [folder/'rig.json',folder/'README.txt',*sorted((folder/'layers').glob('*.png')) ]:
            entry=zipfile.ZipInfo(p.relative_to(folder).as_posix())
            entry.compress_type=zipfile.ZIP_DEFLATED
            entry.external_attr=0o100644<<16
            z.writestr(entry,p.read_bytes())
