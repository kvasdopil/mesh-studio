import {speak} from './speech.js';
import {mouthAnimator} from './mouth.js';
import {gazePad} from './gaze.js';
import {pose,raster} from './engine.js';
import {exportRig,download} from './export.js';
const $=id=>document.getElementById(id);
const rig=await (await fetch('rig.json')).json();
const textureBank=new Map();
await Promise.all([...new Set(rig.layers.flatMap(l=>Object.values(l.variants||{base:l.image}).concat(l.aperture?[l.aperture]:[])))].map(async file=>{
  const img=new Image(); img.src=file;await img.decode();
  const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
  const ctx=c.getContext('2d');ctx.drawImage(img,0,0);textureBank.set(file,ctx.getImageData(0,0,c.width,c.height));
}));
const mouthTexture=mouthAnimator(rig.layers.find(l=>l.id==='mouth'),textureBank);
const apertures=rig.layers.map(l=>textureBank.get(l.aperture));
const enabled=new Set(rig.layers.map(l=>l.id)), ctx=$('stage').getContext('2d');
let angles={},head=0,body=0,clip='Пауза',start=0,last=0;
function slider(parent,title,limit,change){
  const label=document.createElement('label');label.className='range';
  label.innerHTML='<span>'+title+'<output>0°</output></span><input type="range" min="-'+limit+'" max="'+limit+'" value="0">';
  $(parent).append(label);const input=label.querySelector('input'),out=label.querySelector('output');
  input.oninput=()=>{out.value=input.value+'°';change(+input.value);draw()};
  return value=>{input.value=value;out.value=value+'°'};
}
const headControl=slider('turn','Голова',24,v=>{if(clip!=='Пауза')loadPose(sample());head=v;headControl(v)}),bodyControl=slider('turn','Корпус',18,v=>{if(clip!=='Пауза')loadPose(sample());body=v;bodyControl(v)});
let skins={...rig.defaults},controls={...rig.controlDefaults},closeup=false;
const syncControls=[],numeric=[];
function edit(){if(clip!=='Пауза')loadPose(sample())}
function group(parent,name){
  const g=document.createElement('fieldset'),legend=document.createElement('legend');
  g.className='detail-group';legend.textContent=name;g.append(legend);$(parent).append(g);return g;
}
function choice(g,id,title,options){
  const label=document.createElement('label'),el=document.createElement('select');el.id=id;
  label.append(title,el);g.append(label);
  for(const [value,text] of options)el.add(new Option(text,value));
  el.onchange=()=>{const value=el.value;edit();skins[id]=value;el.value=value;draw()};
  syncControls.push(()=>el.value=skins[id]||rig.defaults[id]);
}
function amount(g,id,title,min=-100){
  const label=document.createElement('label'),el=document.createElement('input'),value=document.createElement('output');
  el.id=id;el.type='range';el.min=min;el.max=100;el.value=0;label.className='range';
  const row=document.createElement('span');row.append(title,value);label.append(row,el);g.append(label);numeric.push(id);
  const sync=()=>{el.value=controls[id]||0;value.value=Math.round(+el.value)+'%'};
  el.oninput=()=>{const v=+el.value;edit();controls[id]=v;sync();draw()};syncControls.push(sync);
}
for(const side of ['L','R']){
  const title=side==='L'?'Слева на экране':'Справа на экране';
  const limb=group('limb-controls',title),face=group('face-controls',title);
  for(const [base,label] of [['foot','Голеностоп'],['toe','Носок'],['wrist','Запястье']]){
    const wrap=document.createElement('div');wrap.id=base+'Angle'+side;limb.append(wrap);
    const id=base+side;
    const sync=slider(wrap.id,label,90,v=>{edit();angles[id]=v;if($('joint').value===id)jointControl(v);sync(v)});
    syncControls.push(()=>sync(angles[id]||0));
  }
  choice(limb,'shoe'+side,'Обувь',[['side','Вбок · исходная'],['front','Вперёд']]);
  choice(limb,'hand'+side,'Кисть',[['original','Расслаблена'],['palm','Раскрытая ладонь'],['fist','Кулак']]);
  choice(face,'lid'+side,'Веко',[['open','Открыто'],['closed','Мягко закрыто'],['tight','Зажмурено']]);
  amount(face,'brow'+side,'Высота брови');amount(face,'lidHeight'+side,'Высота века');
  amount(face,'lookX'+side,'Взгляд по горизонтали');amount(face,'lookY'+side,'Взгляд по вертикали');
}
const mouthGroup=group('face-controls','Губы и челюсть');
choice(mouthGroup,'mouth','Форма губ',[['smile','Улыбка'],['closed','Сомкнуты'],['oh','Открытый рот · О']]);
amount($('mouthControl'),'jaw','Открытие рта',0);
const showGaze=gazePad($('gazePad'),$('gazeCenter'),(x,y)=>{
  edit();Object.assign(controls,{lookXL:x,lookXR:x,lookYL:y,lookYR:y});syncControls.forEach(fn=>fn());draw();
});
syncControls.forEach(fn=>fn());
const names=['Таз','Талия','Шея','Плечо слева','Локоть слева','Плечо справа','Локоть справа','Бедро слева','Колено слева','Бедро справа','Колено справа'];
const labels={foot:'Голеностоп',toe:'Носок',wrist:'Запястье',brow:'Бровь',lid:'Веко',jaw:'Челюсть',hairBack:'Волосы сзади',lock:'Прядь',bow:'Ушко банта',bowKnot:'Узел банта'};
rig.bones.forEach(([id],i)=>{
  const base=id.replace(/[LR]$/,'');
  if(names[i]||labels[base])$('joint').add(new Option(names[i]||labels[base]+(id.endsWith('L')?' слева':id.endsWith('R')?' справа':''),id));
});
$('joint').value='lowerR';
const jointControl=slider('angle','Угол',90,v=>{if(clip!=='Пауза')loadPose(sample());angles[$('joint').value]=v;jointControl(v);syncControls.forEach(fn=>fn())});
$('joint').onchange=()=>{
  const id=$('joint').value;
  const limits={hairBack:15,lockL:18,lockR:15,bowKnot:10,bowL:24,bowR:24};
  const input=$('angle').querySelector('input');input.max=limits[id]||90;input.min=-input.max;
  jointControl(angles[id]||0);
};
for(const l of [...rig.layers].reverse()){
  const label=document.createElement('label'),box=document.createElement('input');box.type='checkbox';box.checked=true;
  box.onchange=()=>{if(box.checked)enabled.add(l.id);else enabled.delete(l.id);draw()};
  label.append(box,' '+l.label);$('layers').append(label);
}
function setClip(name){clip=name;$('playKeys').textContent=name==='Моя анимация'?'Пауза анимации':'Проиграть';start=performance.now();for(const b of $('clips').children)b.setAttribute('aria-pressed',b.textContent===clip);$('status').textContent=clip==='Пауза'?'Ручная поза':clip}
for(const name of ['Пауза','Дыхание','Привет','Шаг','Поклон','На носках','Разговор']){
  const b=document.createElement('button');b.textContent=name;b.onclick=()=>{if(name==='Пауза')loadPose(sample());else setClip(name);draw()};$('clips').append(b)
}
const keys=[];
function sample(){
  if(clip==='Моя анимация' && keys.length>=2){
    const phase=(performance.now()-start)/1000, i=Math.floor(phase)%keys.length;
    const from=keys[i], to=keys[(i+1)%keys.length], f=phase%1, mix=f*f*(3-2*f);
    const lerp=(a,b)=>a+(b-a)*mix;
    return {angles:Object.fromEntries(rig.bones.map(([id])=>[id,lerp(from.angles[id]||0,to.angles[id]||0)])),
      skins:{...(f<.5?from.skins:to.skins)},controls:Object.fromEntries(numeric.map(id=>[id,lerp(from.controls?.[id]||0,to.controls?.[id]||0)])),head:lerp(from.head,to.head),body:lerp(from.body,to.body)};
  }
  const a={...angles},t=(performance.now()-start)/1000,s=Math.sin(3*t);
  if(clip==='Дыхание'){a.spine=2*Math.sin(2*t);a.neck=-a.spine*.7;a.upperR=-2*s}
  if(clip==='Привет'){a.upperR=-60;a.lowerR=-77+12*s;a.neck=3}
  if(clip==='Шаг'){a.thighL=12*s;a.thighR=-12*s;a.shinL=15*Math.max(s,0);a.shinR=15*Math.max(-s,0);a.upperL=-8*s;a.upperR=8*s}
  if(clip==='Поклон'){a.spine=10*(1-Math.cos(2*t));a.neck=a.spine*.4}
  const variants={...skins},values={...controls};
  if(clip==='На носках'){
    a.thighL=11;a.shinL=-20;a.footL=-28+10*s;a.toeL=26-9*s;
    a.footR=10+5*s;a.toeR=-16-6*s;a.upperR=-43;a.lowerR=-55;a.wristR=12*s;
    Object.assign(variants,{shoeR:'front',handR:'palm',handL:'fist',lidR:'closed'});
    values.lookXL=55*s;values.browL=45;
  }
  const state={angles:a,head,body,skins:variants,controls:values};
  return clip==='Разговор'?speak(t,state):state;
}
function draw(){
  const state=sample();
  showGaze(state.controls);
  const opening=state.controls.jaw??65;
  $('jaw').value=Math.round(opening);$('jaw').closest('label').querySelector('output').value=Math.round(opening)+'%';
  $('mouth').value=state.skins.mouth;
  const {meshes,bones}=pose(rig,state.angles,state.head,state.body,state.controls,state.skins);
  const visible=new Set(rig.layers.filter(l=>enabled.has(l.id)&&(!l.group||enabled.has(l.group))&&(!l.openOnly||state.skins['lid'+l.openOnly]==='open')&&(!l.openOnly||enabled.has('lid'+l.openOnly))).map(l=>l.id));
  const textures=rig.layers.map(l=>l.id==='mouth'?mouthTexture(state.skins.mouth,opening):textureBank.get(l.variants?.[state.skins[l.id]]||l.image));
  const camera=closeup?{x:121,y:23,w:142}:{x:0,y:0,w:rig.width};
  raster(ctx,rig,textures,meshes,visible,camera,apertures,state.skins);
  ctx.save();const scale=ctx.canvas.width/camera.w;ctx.scale(scale,scale);ctx.translate(-camera.x,-camera.y);
  if($('mesh').checked){
    ctx.strokeStyle='rgba(19,122,98,.64)';ctx.lineWidth=.55;
    rig.layers.forEach((l,k)=>{if(!visible.has(l.id))return;ctx.beginPath();for(const [a,b,c] of l.variantTriangles?.[state.skins[l.id]]||l.triangles){
      ctx.moveTo(...meshes[k][a]);ctx.lineTo(...meshes[k][b]);ctx.lineTo(...meshes[k][c]);ctx.closePath()
    }ctx.stroke()});
  }
  if($('skeleton').checked){
    ctx.strokeStyle='#235994';ctx.fillStyle='#f5c551';ctx.lineWidth=2;
    rig.bones.forEach(([,p],i)=>{const j=rig.bones.findIndex(b=>b[0]===p);if(j>=0){ctx.beginPath();ctx.moveTo(...bones[j]);ctx.lineTo(...bones[i]);ctx.stroke()}});
    for(const pt of bones){ctx.beginPath();ctx.arc(...pt,3.2,0,2*Math.PI);ctx.fill();ctx.stroke()}
  }
  ctx.restore();
}
$('skeleton').onchange=$('mesh').onchange=draw;
$('zoom').onclick=()=>{closeup=!closeup;$('zoom').setAttribute('aria-pressed',closeup);draw()};
$('reset').onclick=()=>loadPose({angles:{},head:0,body:0});
function loadPose(state){
  setClip('Пауза'); angles={...state.angles}; head=state.head; body=state.body;skins={...rig.defaults,...state.skins};controls={...rig.controlDefaults,...state.controls};syncControls.forEach(fn=>fn());
  headControl(head);bodyControl(body);jointControl(angles[$('joint').value]||0);draw();
}
function updateKeys(){
  $('keys').replaceChildren();
  keys.forEach((key,i)=>{
    const b=document.createElement('button');b.textContent=String(i+1);
    b.title='Открыть позу '+(i+1);b.setAttribute('aria-label',b.title);
    b.onclick=()=>loadPose(key);$('keys').append(b);
  });
  $('playKeys').disabled=keys.length<2;
  $('clearKeys').disabled=$('saveKeys').disabled=keys.length===0;
}
$('capture').onclick=()=>{keys.push(sample());updateKeys()};
$('playKeys').onclick=()=>{if(clip==='Моя анимация')loadPose(sample());else setClip('Моя анимация');draw()};
$('clearKeys').onclick=()=>{if(clip==='Моя анимация')loadPose(sample());keys.length=0;updateKeys()};
function session(){return {format:'mesh-keyframes-3',secondsPerSegment:1,loop:true,pose:sample(),keys}}
$('saveKeys').onclick=()=>download(new Blob([JSON.stringify(session(),null,2)],{type:'application/json'}),'keyframes.json');
$('rigZip').onclick=async event=>{event.preventDefault();try{download(await exportRig(session()),'character.zip')}catch(error){$('status').textContent=error.message}};
function tick(now){if(clip!=='Пауза'&&now-last>40){draw();last=now}requestAnimationFrame(tick)}
setClip('Пауза');draw();requestAnimationFrame(tick);
