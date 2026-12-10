"""Compare the rendered neutral pose with the project's original source pixels."""
import base64, functools, io, json, os, threading
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from PIL import Image
from scipy import ndimage
import numpy as np
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
output = root / 'mesh-review'
output.mkdir(exist_ok=True)
server = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(SimpleHTTPRequestHandler, directory=root/'dist'))
threading.Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME_BIN'), args=['--no-sandbox','--no-zygote','--single-process'])
    page = browser.new_page()
    page.goto(f'http://127.0.0.1:{server.server_port}/')
    page.get_by_role('link', name='Меш-студия').click()
    page.get_by_text('Ручная поза').wait_for()
    uri = page.locator('#stage').evaluate('c=>c.toDataURL().split(",")[1]')
    rendered = Image.open(io.BytesIO(base64.b64decode(uri))).convert('RGBA')
    image = Image.open(root/'assets/character.png').resize(rendered.size, Image.Resampling.LANCZOS)
    original = np.asarray(image).astype(float)
    canvas = np.asarray(rendered).astype(float)
    background = original.min(2)>230
    start = np.zeros(background.shape,bool)
    start[0] = True
    silhouette = ~ndimage.binary_propagation(start, mask=background)
    covered = canvas[:,:,3]>127
    union = silhouette|covered
    alpha = canvas[:,:,3:] / 255
    delta = np.abs(original-(canvas[:,:,:3]*alpha+255*(1-alpha)))[union]
    result = {'silhouetteIoU': float((silhouette&covered).sum()/union.sum()),
              'meanAbsoluteChannelDifference255':float(delta.mean())}
    (output/'neutral-comparison.json').write_text(json.dumps(result,indent=2))
    print(result)
    assert result['silhouetteIoU']>.98 and result['meanAbsoluteChannelDifference255']<8
