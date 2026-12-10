"""Split the crown ornament and two front curls from the painted character."""
import numpy as np
from scipy import ndimage as nd
from PIL import Image,ImageDraw

def build_hair(rig,layers,read,save,bounds,attachment,bone,mix,smooth):
    base=layers['hair']
    for name,parent,x,y in [('hairBack','neck',192,80),('lockL','neck',151,107),('lockR','neck',232,107),
                            ('bowKnot','neck',183,54),('bowL','bowKnot',178,54),('bowR','bowKnot',188,53)]:
        bone(name,parent,x,y)
    for vertex in base['vertices']:
        vertex[4]=mix('neck','hairBack',smooth((vertex[1]-120)/56))
    head=layers['head']
    # Work in source pixels so neutral geometry reproduces the original edges.
    canvases={}
    for layer in [base,head]:
        x,y,X,Y=bounds(layer); canvas=np.zeros((1536,1152,4),np.uint8)
        canvas[y:Y,x:X]=read(layer);canvases[layer['id']]=canvas
    def polygon(points):
        img=Image.new('1',(1152,1536))
        ImageDraw.Draw(img).polygon([(round(3*x),round(3*y)) for x,y in points],fill=1)
        return np.asarray(img)
    curls=[
        ('lockL','Прядь слева',[(146,104),(152,102),(153,108),(151,114),(150,119),(152,126),(156,130),(156,134),(153,139),(150,142),(155,143),(158,140),(159,135),(157,130),(156,125),(157,121),(159,125),(161,133),(160,139),(157,145),(151,149),(146,149),(144,146),(143,141),(145,136),(147,132),(144,128),(141,122),(140,116),(142,109)]),
        ('lockR','Прядь справа',[(232,104),(237,107),(242,114),(244,121),(246,130),(246,142),(244,150),(243,158),(240,164),(235,170),(233,176),(229,181),(224,184),(218,184),(216,181),(220,181),(224,178),(225,174),(223,170),(220,165),(220,160),(223,154),(226,150),(224,147),(221,144),(221,141),(224,136),(226,132),(225,127),(226,122),(229,126),(230,130),(229,135),(227,140),(229,144),(233,140),(235,133),(234,126),(232,120),(231,114)])]
    bows=[
        ('bowL','Бант · левое ушко',[(150,36),(160,37),(170,40),(175,43),(180,49),(178,53),(177,58),(173,60),(164,58),(157,54),(153,49),(151,43)]),
        ('bowR','Бант · правое ушко',[(185,55),(186,49),(190,42),(197,37),(212,30),(213,37),(211,47),(207,53),(200,57),(191,58),(185,58)]),
        ('bowKnot','Бант · узел',[(176,57),(176,53),(178,50),(182,49),(184,50),(186,48),(189,48),(189,52),(187,56),(189,57),(183,59),(177,60)])]
    original={k:v.copy() for k,v in canvases.items()}
    for id,label,points in curls+bows:
        isbow=id.startswith('bow')
        region=polygon(points)
        extracted=np.zeros_like(canvases['head'])
        for key in ['hair','head']:
            arr=canvases[key];r,g,b=arr[:,:,:3].astype(np.int16).transpose(2,0,1)
            selected=region&(arr[:,:,3]>0)
            if isbow:
                red=(r>g*1.65+12)&(r>b*1.4+8)&(g<138)
                selected &= nd.binary_dilation(red,iterations=5)
            else:
                selected &= (r<153)&(g<105)&(b<94)
            if not selected.any():continue
            extracted[selected]=arr[selected]
            # Keep an underpainting within the hair volume. Exposed tips and ribbon
            # above the crown lift away cleanly; surrounding hair supplies the color.
            yy,xx=np.where(selected)
            y0=max(0,yy.min()-30);y1=yy.max()+31;x0=max(0,xx.min()-30);x1=xx.max()+31
            sl=np.s_[y0:y1,x0:x1];part=arr[sl];cut=selected[sl]
            # Neighbor colors come from the original hair, excluding ink/red edges.
            rgb=original[key][sl];light=rgb[:,:,0].astype(float)
            donor=(rgb[:,:,3]>0)&(light>54)&(light<130)&(rgb[:,:,1]>36)&(rgb[:,:,1]<90)&(light<rgb[:,:,1]*1.72)
            donor &= ~nd.binary_dilation(region[sl],iterations=3)
            if donor.any():
                near=nd.distance_transform_edt(~donor,return_distances=False,return_indices=True)
                fill=nd.gaussian_filter(rgb[:,:,:3][tuple(near)].astype(float),(4,4,0))
                part[:,:,:3][cut]=fill[cut]
            if isbow:
                Y,X=np.indices(cut.shape);X=(X+x0)/3;Y=(Y+y0)/3
                crown=45.5+((X-184)/12)**2*1.9
                part[:,:,3][cut&(Y<crown)]=0
            elif key=='head':part[:,:,3][cut]=0
            else:
                interior=nd.binary_erosion(original[key][sl][:,:,3]>0,iterations=5)
                part[:,:,3][cut&~interior]=0
        y,x=np.where(extracted[:,:,3]>0)
        box=(int(x.min()//3),int(y.min()//3),int(x.max()//3+1),int(y.max()//3+1))
        a,b,c,d=box
        def weights(x,y):
            if id=='bowKnot':return mix('neck',id,.75)
            if isbow:return mix('bowKnot',id,smooth((abs(x-(178 if id=='bowL' else 188))-8)/8))
            return mix('neck',id,smooth((y-122)/19))
        item=attachment(id,label,box,{'original':extracted[b*3:d*3,a*3:c*3]},weights,2.2,group='head' if isbow else 'hair',face=isbow)
        if not isbow:item['strand']=True
    # The old back layer included occluded pieces of the neckline and apron.
    # Keep these on the torso when the long curls swing past the shoulders.
    cloth=canvases['hair']
    box=(138,155,245,207);x,y,X,Y=box;patch=cloth[y*3:Y*3,x*3:X*3]
    rgb=patch[:,:,:3].astype(float)
    light=(rgb[:,:,0]>145)&(rgb[:,:,1]>91)&(patch[:,:,3]>0)
    take=nd.binary_dilation(light,iterations=3)&(patch[:,:,3]>0)
    fabric=patch.copy();fabric[:,:,3]=np.where(take,patch[:,:,3],0)
    patch[:,:,3][take]=0
    collar=attachment('collar','Горловина и лямки',box,{'original':fabric},
                      lambda x,y:mix('neck','spine',smooth((y-161)/10)),3,group='body')
    rig['layers'].remove(collar);rig['layers'].insert(rig['layers'].index(base)+1,collar)
    for l in [base,head]:
        x,y,X,Y=bounds(l);save(l['id'],canvases[l['id']][y:Y,x:X])
