"""Ask Nano Banana 3 to split a picture into named, registered layers with hidden parts redrawn.

    python mesh-tools/parts_request.py <split>

Each split is one call: its input picture (the character, its A-pose, or a crop of an earlier split's layers
on white), padded to a ratio the model accepts, and up to five named parts over a white
background (layer 0). Writes assets/parts/<split>/<k>-<name>.png at the input's own size and
position, and request.json with the crop and prompt. Needs GEMINI_API_KEY with a paid-tier key.
See the Gemini docs, "Layer decomposition".
"""
import base64, io, json, os, sys, urllib.request
from pathlib import Path
import numpy as np
from PIL import Image

root=Path(__file__).resolve().parents[1]
PARTS=root/'assets/parts'

PREFACE=('Decompose this image into {n} separate full-canvas registered layers, keeping every element at its '
 'EXACT original pixel coordinates and scale (do not re-center, enlarge, rotate or crop any layer). It is a flat '
 'cartoon character prepared for 2D puppet rigging, so every part must be whole: where another part covers it, '
 'redraw the hidden area by continuing its own shapes, colours, shading and dark outline, as if the part were '
 'drawn alone. Keep the original art style, line weight and colours exactly where the part is visible. '
 'The layers, back to front:\n(0) the plain white page with every part removed;\n')

# Hand gestures are new drawings, not a split: each layer redraws both hands at the same wrists.
GESTURES=('These are a cartoon character\'s two hands, cut off at the wrists, for 2D puppet rigging. Draw {n} '
 'separate full-canvas registered layers. In every layer redraw BOTH hands in a new gesture in exactly the same '
 'art style, skin colours, shading and dark outline, each hand attached at the EXACT same wrist position, width and '
 'angle as in this image (the wrist cut stays where it is, so the hand fits its forearm), at the same scale. The '
 'layers:\n(0) the plain white page with no hands;\n')

# name: (source: the character, its A-pose or 'split:layer+layer', crop: None, 'auto' or a box in source
#        pixels, [(layer name, description)], optional prompt preface)
SPLITS={
 'figure':('character',None,[
   ('backhair','the mass of curly hair behind the head: complete behind the face, neck and shoulders, without the front hair, bangs or hairband'),
   ('torso','the neck, the blue shirt with its short sleeves and the apron with its straps, belt and ties: the shirt complete under the apron and arms'),
   ('arms','both bare arms below the sleeves with both hands: complete where they pass behind the apron'),
   ('legs','both legs in dark trousers with both shoes: complete up to the hips under the apron'),
   ('head','the head: the face with ears, eyes, brows, nose and mouth, the front hair and bangs framing the face, and the red hairband with its bow'),
 ]),
 'head':('figure:head','auto',[
   ('face','the bare face with both ears and the nose, the skin complete under the hair, with the brows, eyes, eyelashes and mouth removed and painted over with smooth skin'),
   ('bangs','the front hair: the bangs and the curls framing the face, complete under the hairband'),
   ('hairband','the red hairband with its knotted bow on top, complete where hair covers it'),
   ('features','both eyebrows, both eyes with their eyelashes and lid lines, and the open mouth with teeth and tongue, on their own'),
 ]),
 'features':('head:features','auto',[
   ('brows','both eyebrows'),
   ('lashes','the dark upper eyelid lines with their eyelashes and the thin lower lid lines of both eyes'),
   ('whites','the whites of both eyes, each a complete almond shape continuing under the lid lines'),
   ('irises','both dark brown irises with pupils and white highlights, each a complete circle continuing under the lids'),
   ('mouth','the open mouth with its lips, teeth and tongue'),
 ]),
 'torso':('figure:torso+arms','auto',[
   ('body','the neck and the blue shirt WITHOUT its sleeves: the shirt complete under the apron, under the arms and at both shoulders, each shoulder ending in a smooth rounded outline as if the sleeves were separate pieces'),
   ('apron','the striped apron bib, straps and skirt with its pocket, spoon and whisk, complete under the belt'),
   ('belt','the apron belt across the waist with its tied bow and hanging ties'),
   ('arms','both arms, each with its own short rolled blue shirt sleeve and the bare arm down to the wrist, without the hand: the sleeve complete and rounded at the top of the shoulder and the skin complete inside the sleeve, so the arm can be raised sideways like a puppet limb'),
   ('hands','both hands, each complete from the wrist with all its fingers'),
 ]),
 'shirt':('figure:torso','auto',[
   ('body','the neck and the blue shirt with both sleeves cut away at the armhole seams: the blue shirt fabric covers the top of each shoulder down to the armhole seam, with a dark outline along each armhole and no bare skin at the shoulders; the shirt complete under the apron'),
   ('sleeves','both short rolled blue shirt sleeves on their own'),
 ]),
 # The rig is bound with the arms in an A-pose (pose_request.py): its arms and hands come from that picture.
 'apose':('apose',None,[
   ('arms','both arms, each with its own short rolled blue shirt sleeve and the bare arm down to the wrist, without the hand: the sleeve complete and rounded at the top of the shoulder and the skin complete inside the sleeve, so the arm can turn about the shoulder like a puppet limb'),
   ('hands','both hands, each complete from the wrist with all its fingers'),
 ]),
 'gestures':('apose:hands','auto',[
   ('palms','open hands with the palm facing the viewer, fingers slightly spread, as in a friendly wave'),
   ('fists','closed fists with the knuckles facing the viewer and the thumb wrapped over the fingers'),
 ],GESTURES),
 'legs':('figure:legs','auto',[
   ('legs','both legs in dark trousers from the waist to the ankle, complete under the trouser hems'),
   ('feet','both brown shoes, each complete where the trouser hem covers it'),
 ]),
}

def _key():
    if 'GEMINI_API_KEY' in os.environ:return os.environ['GEMINI_API_KEY']
    for line in Path('~/projects/.env').expanduser().read_text().splitlines():
        if line.startswith('GEMINI_API_KEY='):return line.split('=',1)[1].strip().strip('"\'')
    raise SystemExit('GEMINI_API_KEY is not set')

RATIOS={'1:1':1,'3:4':3/4,'4:3':4/3,'2:3':2/3,'3:2':3/2,'9:16':9/16,'16:9':16/9}

def _input(source,crop):
    """The picture to send (RGB on white) and its box in source pixels, padded to an accepted ratio."""
    if source in ('character','apose'):
        img=Image.open(root/('assets/character.png' if source=='character' else 'assets/character-apose.png')).convert('RGBA')
    else:
        split,names=source.split(':')
        img=Image.new('RGBA',(1152,1536),(0,0,0,0))
        for name in names.split('+'):
            img.alpha_composite(Image.open(next((PARTS/split).glob(f'*-{name}.png'))).convert('RGBA'))
    if crop=='auto':
        # The parts' own box with a margin, so the model sees them large.
        ys,xs=np.nonzero(np.asarray(img)[:,:,3]>16);m=round(.08*max(np.ptp(xs),np.ptp(ys)))
        crop=(xs.min()-m,ys.min()-m,xs.max()+m,ys.max()+m)
    x0,y0,x1,y1=crop or (0,0,img.width,img.height)
    w,h=x1-x0,y1-y0
    ratio=min(RATIOS,key=lambda r:abs(np.log(RATIOS[r]*h/w)))
    # Grow the box to the ratio about its centre.
    if RATIOS[ratio]*h>w:w2,h2=round(RATIOS[ratio]*h),h
    else:w2,h2=w,round(w/RATIOS[ratio])
    box=(x0-(w2-w)//2,y0-(h2-h)//2);box=tuple(int(v) for v in (*box,box[0]+w2,box[1]+h2))
    page=Image.new('RGBA',(w2,h2),(255,255,255,255))
    page.alpha_composite(img.crop(box))
    return page.convert('RGB'),box,ratio

def request(name):
    source,crop,layers,*preface=SPLITS[name]
    picture,box,ratio=_input(source,crop)
    prompt=(preface[0] if preface else PREFACE).format(n=len(layers)+1)+''.join(
        f'({k}) {label}: {text}, isolated at its exact original position and size on a transparent background;\n'
        for k,(label,text) in enumerate(layers,1))
    buf=io.BytesIO();picture.save(buf,'PNG')
    body={'model':'gemini-nano-banana-3',
          'input':[{'type':'image','mime_type':'image/png','data':base64.b64encode(buf.getvalue()).decode()},
                   {'type':'text','text':prompt}],
          'response_format':{'type':'image','mime_type':'image/png','image_size':'2K','aspect_ratio':ratio},
          'generation_config':{'thinking_level':'high'}}
    req=urllib.request.Request('https://generativelanguage.googleapis.com/v1beta/interactions',data=json.dumps(body).encode(),
        headers={'Content-Type':'application/json','x-goog-api-key':_key(),'Api-Revision':'2026-05-20'})
    reply=json.load(urllib.request.urlopen(req,timeout=900))
    images=[]
    for step in reply.get('steps',[]):
        if step.get('type')!='model_output':continue
        for block in step.get('content',[]):
            if block.get('type')=='image' and block.get('data'):images.append(block['data'])
    out=PARTS/name;out.mkdir(parents=True,exist_ok=True)
    picture.save(out/'input.png')
    names=['page',*[l for l,_ in layers]]
    print(f'{name}: {len(images)} layers back for {len(names)} asked, box {box}, ratio {ratio}')
    for k,data in enumerate(images):
        layer=Image.open(io.BytesIO(base64.b64decode(data))).convert('RGBA').resize(picture.size,Image.LANCZOS)
        # Back on the source canvas, so layers from different splits stack directly.
        canvas=Image.new('RGBA',(1152,1536),(0,0,0,0));canvas.paste(layer,box[:2])
        canvas.save(out/f'{k}-{names[k] if k<len(names) else "extra"}.png')
    (out/'request.json').write_text(json.dumps({'source':source,'box':box,'ratio':ratio,'prompt':prompt,
        'usage':reply.get('usage')},indent=1))

if __name__=='__main__':
    for name in sys.argv[1:]:request(name)
