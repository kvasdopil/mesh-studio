from pathlib import Path
from playwright.sync_api import sync_playwright
import json,zipfile,os,threading,functools,subprocess
import numpy as np
from PIL import Image
from io import BytesIO
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
root=Path(__file__).resolve().parents[1]
out=root/'mesh-review';out.mkdir(exist_ok=True)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(SimpleHTTPRequestHandler,directory=str(root/'dist')))
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROME_BIN'),args=['--no-sandbox','--no-zygote','--single-process'])
 page=b.new_page(viewport={'width':1100,'height':830})
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(f'http://127.0.0.1:{server.server_port}/')
 page.get_by_role('link',name='Меш-студия').click()
 page.get_by_text('Ручная поза').wait_for()
 def shot(name):page.screenshot(path=out/(name+'.png'))
 shot('neutral')
 metrics=page.evaluate("""async()=>{
 const rig=await(await fetch('rig.json')).json(),{pose}=await import('./engine.js');
 const base=pose(rig,{},0,0),bend=pose(rig,{lowerR:-80},0,0);
 let error=0,rest=0,mixed=0,tris=0,wrist=0,folds=0;
 rig.layers.forEach((l,k)=>{
 tris+=l.triangles.length;
 for(const [i,[x,y,u,v,ws]] of l.vertices.entries()){
 error=Math.max(error,Math.abs(ws.reduce((s,w)=>s+w[1],0)-1));if(ws.length>1)mixed++;
 rest=Math.max(rest,Math.hypot(base.meshes[k][i][0]-x,base.meshes[k][i][1]-y));
 if(l.id==='handR'&&y>320)wrist=Math.max(wrist,Math.hypot(bend.meshes[k][i][0]-x,bend.meshes[k][i][1]-y));
 if(u<0||u>1||v<0||v>1)throw Error('UV');
 }
 if(l.id==='armR')for(const ids of l.triangles){
 const [a,b,c]=ids.map(i=>bend.meshes[k][i]);if((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])<=0)folds++;
 }
 });return {error,rest,mixed,tris,wrist,folds}
 }""")
 assert metrics['error']<1e-5 and metrics['rest']<1e-6 and metrics['mixed']>100 and metrics['wrist']>75
 def slide(sel,val):page.locator(sel).evaluate('(el,v)=>{el.value=v;el.dispatchEvent(new Event("input"))}',val)
 slide('#angle input',-80);shot('elbow-80')
 page.get_by_role('button',name='Сбросить').click()
 page.get_by_role('button',name='Привет').click();shot('wave')
 page.get_by_role('button',name='Сбросить').click()
 slide('#turn label:first-child input',24);slide('#turn label:last-child input',18);shot('yaw')
 page.locator('#mesh').check();page.locator('#skeleton').check();shot('overlay')
 page.get_by_text('Слои персонажа').click();page.locator('#layers input').first.uncheck()
 with page.expect_download() as dl:page.get_by_role('link',name='Скачать риг').click()
 with zipfile.ZipFile(dl.value.path()) as z:assert 'session.json' in z.namelist() and not z.testzip()
 page.locator('#reset').click()
 page.locator('#capture').click();assert page.locator('#playKeys').is_disabled()
 slide('#angle input',-80);slide('#turn label:first-child input',20);slide('#turn label:last-child input',12)
 page.locator('#capture').click()
 page.get_by_role('button',name='Открыть позу 1').click()
 assert page.locator('#angle input').input_value()=='0'
 page.locator('#playKeys').click();page.wait_for_timeout(360);page.locator('#playKeys').click()
 assert -80<float(page.locator('#angle input').input_value())<0
 assert 0<float(page.locator('#turn label:first-child input').input_value())<20
 with page.expect_download() as anim:page.locator('#saveKeys').click()
 saved=json.loads(anim.value.path().read_text());assert saved['keys'][1]['angles']['lowerR']==-80 and saved['keys'][1]['body']==12
 page.locator('#clearKeys').click();assert page.locator('#playKeys').is_disabled()
 page.reload();page.get_by_text('Ручная поза').wait_for()
 page.locator('#zoom').click();page.locator('#stage').screenshot(path=out/'face-original.png')
 page.locator('#expressions summary').click()
 for side in 'LR':
  page.select_option('#lid'+side,'tight');slide('#brow'+side,65 if side=='L' else -50)
 page.select_option('#mouth','oh');slide('#jaw',65);page.locator('#stage').screenshot(path=out/'face-tight.png')
 page.locator('#reset').click()
 for side in 'LR':
  slide('#lookX'+side,-95);slide('#lookY'+side,70);slide('#brow'+side,65)
 page.select_option('#mouth','closed');page.locator('#stage').screenshot(path=out/'face-gaze.png')
 page.select_option('#lidL','closed');page.locator('#stage').screenshot(path=out/'face-wink.png')
 # Closed eyes must be completely unaffected by pupil translation.
 for side in 'LR':page.select_option('#lid'+side,'tight')
 closed=page.locator('#stage').screenshot()
 for side in 'LR':slide('#lookX'+side,100);slide('#lookY'+side,-100)
 assert closed==page.locator('#stage').screenshot()
 page.locator('#reset').click();page.locator('#zoom').click();page.locator('#expressions summary').click()
 page.locator('#extremities summary').click()
 def pixels():return np.array(Image.open(BytesIO(page.locator('#stage').screenshot())).convert('RGB'))
 original=pixels()
 for side in 'LR':
  for part,variants in [('hand',['palm','fist']),('shoe',['front'])]:
   outputs=[]
   for skin in variants:
    page.select_option('#'+part+side,skin);snap=pixels()
    assert np.any(abs(snap.astype(float)-original)>18,axis=2).sum()>40
    outputs.append(snap)
   if len(outputs)==2:assert np.any(outputs[0]!=outputs[1],axis=2).sum()>80
   page.select_option('#'+part+side,'original' if part=='hand' else 'side')
 page.locator('#capture').click()
 for side in 'LR':
  page.select_option('#shoe'+side,'front');page.select_option('#hand'+side,'palm')
  for bone,angle in [('foot',65),('toe',-70),('wrist',23)]:
   page.select_option('#joint',bone+side);slide('#angle input',angle if side=='L' else -angle)
 page.locator('#stage').screenshot(path=out/'feet-flex.png')
 page.locator('#expressions summary').click();slide('#lookXR',80);page.select_option('#lidL','tight')
 page.locator('#capture').click();page.locator('#keys button').first.click()
 assert page.locator('#shoeR').input_value()=='side'
 page.locator('#playKeys').click();page.wait_for_timeout(630);page.locator('#playKeys').click()
 assert page.locator('#shoeR').input_value()=='front' and 0<int(page.locator('#lookXR').input_value())<80
 with page.expect_download() as zdl:page.locator('#rigZip').click()
 with zipfile.ZipFile(zdl.value.path()) as z:
  data=json.loads(z.read('session.json'));assert data['keys'][1]['skins']['lidL']=='tight' and data['keys'][1]['controls']['lookXR']==80 and not z.testzip()
 page.locator('#reset').click()
 page.get_by_role('button',name='На носках').click()
 page.locator('#stage').screenshot(path=out/'toe-dance.png')
 page.set_viewport_size({'width':390,'height':844});page.reload();page.get_by_text('Ручная поза').wait_for();shot('mobile')
 page.locator('#extremities summary').click();page.select_option('#shoeR','front');slide('#toeAngleR input',70)
 page.locator('#expressions summary').click();page.select_option('#lidR','closed')
 page.locator('#lidR').scroll_into_view_if_needed();shot('mobile-controls')
 assert page.evaluate('document.documentElement.scrollWidth<=innerWidth') and not errors
 subprocess.run(['node',str(root/'mesh-tools/articulation.mjs')],check=True)
 (out/'metrics.json').write_text(json.dumps(metrics,indent=2));print(metrics)
