"""Ask Nano Banana 3 for a metric depth map of assets/character.png.

    python mesh-tools/depth_request.py [apose]

Writes assets/depth-raw.png (rainbow-coded metres, decoded by depth.py) and
assets/depth.png (grey preview, near is bright, transparent background). With `apose` it maps
assets/character-apose.png instead and writes assets/depth-apose-raw.png, which depth.py uses for
the arms and hands only. Needs
GEMINI_API_KEY with a paid-tier key. The model is not deterministic: a new map changes
every z in rig.json, so rebuild and check the turns after replacing it.
See the Gemini cookbook quickstart "Promptable_visual_perception".
"""
import base64, io, json, os, sys, urllib.request
from pathlib import Path
import numpy as np
from PIL import Image
from depth import metres

PROMPT=('[TASK: MONOCULAR_METRIC_DEPTH] Produce a pixel-aligned metric depth visualization registered 1:1 to '
 'this image using strictly this continuous rainbow color gradient in meters (do not use any other colormap): '
 'black at 0m, dark red at 0.38m, red at 0.80m, orange at 1.28m, yellow at 1.83m, yellow-green at 2.47m, green '
 'at 3.23m, aquamarine at 4.14m, cyan at 5.28m, sky blue at 6.73m, blue at 8.71m, violet at 11.6m, magenta at '
 '16.5m, pink at 27.4m, pale pink at 50m, and white at infinity. This is a flat 2D cartoon illustration of a '
 'single standing character; do not treat it as a flat surface: estimate the depth of the 3D figure it depicts, '
 'as if it were a real person standing about 1.5m from the camera, with rounded volumes for the head, face '
 '(nose, cheeks), hair, torso, arms, hands, legs and shoes. The empty white background is infinitely far away '
 'and must be pure white. Keep sharp silhouettes that match the character outline exactly, smooth gradients, '
 'and no original colors, textures, outlines or shadows.')

root=Path(__file__).resolve().parents[1]
apose=sys.argv[1:]==['apose']
source=root/('assets/character-apose.png' if apose else 'assets/character.png')
body={'model':'gemini-nano-banana-3',
      'input':[{'type':'text','text':PROMPT},
               {'type':'image','mime_type':'image/png','data':base64.b64encode(source.read_bytes()).decode()}],
      # Lossless PNG: JPEG would corrupt the colour code.
      'response_format':{'type':'image','mime_type':'image/png','image_size':'2K','aspect_ratio':'3:4'},
      'generation_config':{'thinking_level':'medium'}}
request=urllib.request.Request('https://generativelanguage.googleapis.com/v1beta/interactions',
    data=json.dumps(body).encode(),headers={'Content-Type':'application/json','x-goog-api-key':os.environ['GEMINI_API_KEY']})
reply=json.load(urllib.request.urlopen(request,timeout=600))
images=[]
def walk(o):
    if isinstance(o,dict):
        if o.get('data') and 'image' in str(o.get('mime_type',o.get('type',''))):images.append(o['data'])
        for v in o.values():walk(v)
    elif isinstance(o,list):
        for v in o:walk(v)
walk(reply)
raw=base64.b64decode(images[-1])
(root/('assets/depth-apose-raw.png' if apose else 'assets/depth-raw.png')).write_bytes(raw)
if apose:raise SystemExit('wrote assets/depth-apose-raw.png')
size=Image.open(source).size
d=np.asarray(Image.fromarray(metres(np.asarray(Image.open(io.BytesIO(raw)).convert('RGB'))).astype(np.float32)).resize(size,Image.NEAREST))
figure=d<5;near,far=np.percentile(d[figure],[.5,99.5])
grey=(np.clip((far-d)/(far-near),0,1)*255).astype(np.uint8)
Image.fromarray(np.dstack([grey,grey,grey,figure*np.uint8(255)])).save(root/'assets/depth.png')
print('depth on the figure: %.2f–%.2f m'%(near,far))
