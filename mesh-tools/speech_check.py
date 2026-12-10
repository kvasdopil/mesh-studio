"""Exercise the public entry point, pointer, touch and keyboard using the actual canvas."""
from pathlib import Path
import base64,functools,io,json,os,threading,zipfile
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from playwright.sync_api import sync_playwright
from PIL import Image
import numpy as np
root=Path(__file__).resolve().parents[1]
out=root/'mesh-review';out.mkdir(exist_ok=True)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(SimpleHTTPRequestHandler,directory=str(root/'dist')))
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROME_BIN'),args=['--no-sandbox','--no-zygote','--single-process'])
    page=browser.new_page(viewport={'width':1150,'height':870},has_touch=True)
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(f'http://127.0.0.1:{server.server_port}/')
    page.get_by_role('link',name='Меш-студия').click();page.get_by_text('Ручная поза').wait_for()
    def canvas():
        data=page.locator('#stage').evaluate('c=>c.toDataURL().split(",")[1]')
        return Image.open(io.BytesIO(base64.b64decode(data))).convert('RGBA')
    def frame(name):
        img=canvas();bg=Image.new('RGB',img.size,'#efeae2');bg.paste(img,mask=img.getchannel('A'));bg.save(out/(name+'.png'))
    def slide(id,v):
        page.locator(id).evaluate('(el,v)=>{el.value=v;el.dispatchEvent(new Event("input"))}',v)
    page.locator('#zoom').click();assert page.locator('#jaw').input_value()=='65'
    page.locator('#expressions summary').click()
    closed=[]
    for form in ['smile','oh','closed']:
        page.select_option('#mouth',form);slide('#jaw',0);closed.append(np.array(canvas()))
        if form=='oh':frame('speech-closed')
    assert all(np.array_equal(closed[0],a) for a in closed)
    page.select_option('#mouth','oh');slide('#jaw',1)
    delta=int(np.abs(np.array(canvas()).astype(int)-closed[0]).max())
    assert delta<=5,delta
    slides=[]
    for percent in [15,30,50,65,85,100]:
        slide('#jaw',percent);slides.append(np.array(canvas()))
    assert all(np.any(a!=b) for a,b in zip(slides,slides[1:]))
    page.locator('#reset').click()
    pad=page.locator('#gazePad');pad.scroll_into_view_if_needed();r=pad.bounding_box()
    page.mouse.move(r['x']+r['width']*.5,r['y']+r['height']*.5);page.mouse.down()
    page.mouse.move(r['x']+r['width']*.8,r['y']+r['height']*.28,steps=4);page.mouse.up()
    assert 55<=int(pad.get_attribute('data-x'))<=62
    assert page.locator('#lookXL').input_value()==page.locator('#lookXR').input_value()
    pad.focus();page.keyboard.press('ArrowRight');page.keyboard.press('Home');assert pad.get_attribute('data-x')=='0'
    slide('#lookXL',80);assert pad.get_attribute('data-x')=='40' and page.locator('#lookXR').input_value()=='0'
    page.locator('#gazeCenter').click();assert pad.get_attribute('data-x')=='0'
    for bone in ['hairBack','lockL','lockR','bowKnot','bowL','bowR']:
        page.select_option('#joint',bone);slide('#angle input',8)
    slide('#jaw',30);page.locator('#capture').click()
    page.locator('#reset').click();page.locator('#capture').click()
    page.locator('#keys button').first.click();assert page.locator('#jaw').input_value()=='30'
    with page.expect_download() as d:page.locator('#rigZip').click()
    with zipfile.ZipFile(d.value.path()) as z:
        data=json.loads(z.read('session.json'));assert data['keys'][0]['angles']['lockR']==8 and data['keys'][0]['controls']['jaw']==30
    page.locator('#reset').click();page.clock.install();page.clock.pause_at('2050-01-01T00:00:00Z')
    page.get_by_role('button',name='Разговор',exact=True).click()
    track=[]
    last=0
    for t in [0.60,1.26,2.57,3.37,4.53,5.78,6.32,7.14]:
        page.clock.run_for(round((t-last)*1000));last=t
        state={'t':t,'open':int(page.locator('#jaw').input_value()),'form':page.locator('#mouth').input_value(),'x':int(pad.get_attribute('data-x'))}
        track.append(state)
        if t in [0.60,1.26,2.57,3.37,4.53]:frame('speech-'+str(t).replace('.','-'))
    assert any(s['open']==0 for s in track) and any(s['form']=='oh' and s['open']>50 for s in track)
    assert min(s['x'] for s in track)<-50 and max(s['x'] for s in track)>45
    page.locator('#zoom').click();page.locator('#skeleton').check();frame('speech-rig')
    page.get_by_role('button',name='Пауза',exact=True).click()
    page.set_viewport_size({'width':390,'height':844});pad.scroll_into_view_if_needed();r=pad.bounding_box()
    page.touchscreen.tap(r['x']+r['width']*.2,r['y']+r['height']*.75)
    assert int(pad.get_attribute('data-x'))<-45 and int(pad.get_attribute('data-y'))>40
    page.locator('#skeleton').uncheck();page.screenshot(path=out/'speech-mobile.png')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth') and not errors
    metrics=page.evaluate("""async()=>{
      const {speak}=await import('./speech.js'),{pose}=await import('./engine.js'),rig=await(await fetch('rig.json')).json();
      const names=['hair','lockL','lockR','bowKnot','bowL','bowR'];
      const report={},phases={};
      for(const n of names){report[n]={mixed:0,minArea:Infinity,maxDifference:0};phases[n]=[]}
      for(let sample=0;sample<148;sample++){
        const s=speak(sample*.05,{angles:{},controls:{},skins:{},head:0,body:0});
        const m=pose(rig,s.angles,s.head,0,s.controls,s.skins).meshes;
        const rigid=pose(rig,{neck:s.angles.neck,spine:s.angles.spine},s.head,0,s.controls,s.skins).meshes;
        for(const n of names){
          const k=rig.layers.findIndex(l=>l.id===n),l=rig.layers[k],v=m[k],r=report[n];
          phases[n].push(s.angles[n==='hair'?'hairBack':n]);r.mixed=l.vertices.filter(p=>p[4].length>1).length;
          for(const [i,[x,y]] of v.entries())r.maxDifference=Math.max(r.maxDifference,Math.hypot(x-rigid[k][i][0],y-rigid[k][i][1]));
          for(const ids of l.triangles){const [a,b,c]=ids.map(i=>v[i]);r.minArea=Math.min(r.minArea,(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))}
        }
      }
      return {report,uniqueTracks:new Set(Object.values(phases).map(v=>v.join(','))).size};
    }""")
    assert metrics['uniqueTracks']==6 and all(v['mixed']>0 and v['minArea']>0 and v['maxDifference']>.005 for v in metrics['report'].values())
    metrics.update(clip=track,maximumChannelChangeFrom0To1=delta)
    (out/'speech-metrics.json').write_text(json.dumps(metrics,indent=2));print(metrics)
