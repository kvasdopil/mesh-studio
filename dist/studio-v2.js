'use strict';
const $=id=>document.getElementById(id), svg=$('stage'), NS='http://www.w3.org/2000/svg';
const V=(x=0,y=0,z=0)=>({x,y,z}), plus=(a,b)=>V(a.x+b.x,a.y+b.y,a.z+b.z), minus=(a,b)=>V(a.x-b.x,a.y-b.y,a.z-b.z), times=(a,n)=>V(a.x*n,a.y*n,a.z*n), magnitude=a=>Math.hypot(a.x,a.y,a.z), dot3=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const normal=(a,b=V(1,0,0))=>magnitude(a)>1e-8?times(a,1/magnitude(a)):b, rad=a=>a*Math.PI/180, round=n=>Math.round(n*100)/100;
const rotate=(p,a)=>{const s=Math.sin(rad(a)), c=Math.cos(rad(a));return V(p.x*c-p.y*s,p.x*s+p.y*c,p.z)};
const turn=(p,a)=>{const s=Math.sin(rad(a)), c=Math.cos(rad(a));return V(p.x*c+p.z*s,p.y,-p.x*s+p.z*c)};
function solve3(a,t,pole,l1,l2,side,max){
 const d=minus(t,a),u=normal(d,V(0,1,0));
 const reach=Math.sqrt(l1*l1+l2*l2+2*l1*l2*Math.cos(max));
 const e=clamp(magnitude(d),reach,l1+l2-.05);
 const v=minus(pole,a);
 let w=minus(v,times(u,dot3(v,u)));
 if(magnitude(w)<.01){const f=Math.abs(u.z)<.75?V(0,0,1):V(1,0,0);w=minus(f,times(u,dot3(f,u)))}
 const x=(l1*l1-l2*l2+e*e)/(2*e),h=Math.sqrt(Math.max(0,l1*l1-x*x));
 return [a,plus(a,plus(times(u,x),times(normal(w),h*side))),plus(a,times(u,e))];
}
const cfg=[
 ['lh','le','ls',-1,true,58,56],['rh','re','rs',1,true,58,56],
 ['lf','lk','lp',-1,false,66,64],['rf','rk','rp',1,false,66,64],
].map(([id,k,b,s,arm,l1,l2])=>({id,k,b,s,arm,l1,l2}));
const labels={root:'Весь персонаж',hips:'Таз',chest:'Грудная клетка',head:'Голова',lc:'Плечо слева',rc:'Плечо справа',lh:'Кисть слева',rh:'Кисть справа',le:'Локоть слева',re:'Локоть справа',lf:'Стопа слева',rf:'Стопа справа',lk:'Колено слева',rk:'Колено справа',toeL:'Носок слева',toeR:'Носок справа',hairL:'Прядь слева',hairR:'Прядь справа'};
const order=['root','hips','chest','head','lc','rc','le','re','lk','rk','lh','rh','lf','rf','toeL','toeR','hairL','hairR'];
const ends={lh:[-79,337,6],rh:[79,337,6],lf:[-37,435,11],rf:[37,435,11],le:[-102,266,10],re:[102,266,10],lk:[-65,377,33],rk:[65,377,33]};
const presets=[
 ['Стойка',{},{}],
 ['Привет',{rh:[128,157,24],re:[105,227,35]},{headRoll:-12,handR:'open',eyes:'happy'}],
 ['Танец',{lh:[-100,167,16],rh:[111,199,50],lf:[-116,374,60],rk:[46,372,45]},{headRoll:13,eyes:'happy',mouth:'open',handL:'open',handR:'open',j:{chest:-15,hips:14,lf:-18}}],
 ['Шаг',{lf:[-37,412,97],rf:[33,440,-52],lh:[-64,278,-50],rh:[70,279,63]},{headYaw:9}],
 ['Прыжок',{root:[0,266,0],lh:[-117,146,25],rh:[115,151,35],lf:[-71,388,67],rf:[69,398,-24]},{eyes:'wink',mouth:'open',handR:'open',j:{rf:17,lf:-24}}],
 ['Присед',{hips:[0,44,-6],chest:[0,-22,27],head:[0,-63,4],lh:[-63,289,84],rh:[76,292,84],lk:[-67,386,102],rk:[66,386,102]},{headPitch:11,handL:'fist',handR:'fist',j:{hips:-12}}],
 ['Кик',{lf:[-104,338,95],rf:[43,436,8],lh:[-102,255,54],rh:[102,298,-21]},{headRoll:-15,j:{chest:18,lf:-12},handL:'fist',handR:'fist'}],
 ['Равновесие',{lf:[-59,371,-65],rf:[37,434,2],lh:[-147,220,15],rh:[142,232,13]},{headRoll:9,handL:'open',handR:'open'}],
 ['Удивление',{lh:[-64,168,41],rh:[62,166,45],le:[-108,246,21],re:[101,243,21]},{eyes:'surprised',mouth:'o',handL:'open',handR:'open',headPitch:-8}],
 ['Победа',{lh:[-113,225,19],rh:[97,151,27],lf:[-48,434,5],rf:[55,431,21]},{eyes:'happy',mouth:'open',handR:'peace',headRoll:11}],
];
const opts=['eyes','mouth','handL','handR','headRoll','headYaw','headPitch'];
const defaults={eyes:'open',mouth:'smile',handL:'relaxed',handR:'relaxed',headRoll:0,headYaw:0,headPitch:0};
let st, selected='head', mode='pose', bones=false, drag, view=0, current=0;
const file={
 'eyes-open':'eyes-open','eyes-happy':'eyes-happy','eyes-wink':null,'eyes-surprised':'eyes-surprised','eyes-sleep':null,
 'mouth-smile':'mouth-smile','mouth-open':'mouth-grin','mouth-o':'mouth-o','mouth-smirk':null,
 'hand-relaxed':'hand-relaxed','hand-open':'hand-wave','hand-fist':'hand-fist','hand-peace':null,
 'head':'head',
};
const loaded=new Map();
for(const name of new Set(Object.values(file).filter(Boolean))){
 const im=new Image();im.onload=()=>{loaded.set(name,{w:im.naturalWidth,h:im.naturalHeight});if(st) render()};im.src='art/'+name+'.png';
}
function reset(p=0){
 const o=presets[p][1], misc=presets[p][2];
 st={world:Object.fromEntries(Object.entries({root:[0,299,0],hips:[0,12,0],chest:[0,-43,0],head:[0,-80,0],lc:[-46,-14,0],rc:[46,-14,0],...ends,...o}).map(([id,coords])=>[id,V(...coords)])),
  j:{...misc.j},flip:{},...defaults,...misc};
 st.j={...misc.j};
 current=p;
 for(const id of opts)$(id).value=st[id];
 refresh();
}
const at=(x,y)=>`${round(x)},${round(y)}`;
const tr=(x,y)=>`translate(${round(x)} ${round(y)})`;
const anc=(a,b)=>at(a.x,b??a.y);
const mix=(a,b,t)=>plus(times(a,1-t),times(b,t));
const CP=(p,a=view)=>{const v=turn(p,a);return V(255+v.x,v.y,v.z)};
const line=(points,stroke='#edcf91',width=1.6)=>`<path d="M${points.map(p=>anc(p)).join('L')}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const circ=(p,r,fill='#ffdb76',extra='')=>`<circle cx="${round(p.x)}" cy="${round(p.y)}" r="${r}" fill="${fill}" ${extra}/>`;
const palette={outline:'#15131c',hood:'#2c2933',hood2:'#3b3543',gold:'#ffd36a',light:'#fff0c7',skin:'#f9d5a5',dark:'#221f28',trim:'#885b31'};
function relShip(a,b,r){
 const v=unit(sub(b,a));return P(-v.y*r,v.x*r)
}
function skinPath([a,b,c],r0,r1,r2){
 const n0=relShip(a,b,1),n1=relShip(b,c,1),pad=(p,n,r)=>P(p.x+n.x*r,p.y+n.y*r);
 const a0=pad(a,n0,r0),a1=pad(a,n0,-r0),b0=pad(b,n0,r1),b1=pad(b,n1,r1),bb0=pad(b,n0,-r1),bb1=pad(b,n1,-r1),c0=pad(c,n1,r2),c1=pad(c,n1,-r2),m0=pad(mix(b,c,.34),n1,r1*.76+r2*.24),m1=pad(mix(b,c,.34),n1,-(r1*.76+r2*.24));
 return `M${anc(a0)} L${anc(mix(a0,b0,.76))} Q${anc(mix(b0,b1,.5))} ${anc(m0)} L${anc(c0)} Q${anc(c)} ${anc(c1)} L${anc(m1)} Q${anc(mix(bb0,bb1,.5))} ${anc(mix(a1,bb0,.76))} L${anc(a1)} Q${anc(a)} ${anc(a0)} Z`;
}
function img(key,x,y,w,h,extras=''){
 const val=file[key], d=loaded.get(val); if(!val||!d)return '';
 return `<image href="art/${val}.png" x="${round(x)}" y="${round(y)}" width="${round(w)}" height="${round(h)}" preserveAspectRatio="xMidYMid meet" class="asset-image" ${extras}/>`
}
function joint(id){return st.j[id]||0}
function bodyGeometry(){
 const w=st.world, root=w.root, hip=plus(root,rotate(w.hips,joint('root'))), chest=plus(root,rotate(w.chest,joint('root'))), head=plus(chest,rotate(w.head,joint('chest')+joint('root')));
 const shoulders=Object.fromEntries(['lc','rc'].map(id=>[id,plus(chest,rotate(w[id],joint('chest')+joint('root')))]));
 const hipPoints={lp:plus(hip,rotate(V(-25,7,0),joint('hips')+joint('root'))),rp:plus(hip,rotate(V(25,7,0),joint('hips')+joint('root')))};
 const maps={root,hips:hip,chest,head,lc:shoulders.lc,rc:shoulders.rc};
 const limbs={};
 for(const q of cfg){
   const b=q.arm?shoulders[q.s<0?'lc':'rc']:hipPoints[q.b]; 
   const p=solve3(b,w[q.id],w[q.k],q.l1,q.l2,st.flip[q.id]?-1:1,q.arm?2.54:2.28);
   limbs[q.id]={a:p[0],k:p[1],t:p[2],q}; maps[q.k]=p[1];maps[q.id]=p[2];
   if(!q.arm)maps[q.s<0?'toeL':'toeR']=plus(p[2],rotate(V(q.s*17,8,24),joint(q.id)+joint(q.s<0?'toeL':'toeR')));
 }
 const hr=st.headRoll+joint('root')+joint('chest'),hy=st.headYaw;
 maps.hairL=plus(head,turn(rotate(V(-38,25,16),hr+joint('hairL')),hy));
 maps.hairR=plus(head,turn(rotate(V(38,25,16),hr+joint('hairR')),hy));
 return {maps,limbs,hipPoints};
}
function limbSprite(q,[a,k,t],yaw){
 const main=skinPath([a,k,t],q.arm?19:22,q.arm?15:19,q.arm?11:13);
 const gg=palette;
 const vx=t.x-k.x, vy=t.y-k.y;
 const angle=q.arm?Math.atan2(vy,vx)*180/Math.PI:clamp((t.x-k.x)*.46,-19,19);
 const att=Math.cos(rad(yaw))*q.s<0?-1:1;
 const gl=q.id==='lh'?st.handL:st.handR;
 let finish='';
 if(q.arm){
  const aa=angle+joint(q.id)+180;
  const gen=img('hand-'+gl,-28,-17,40,34);
  const props=[
   'M0-10C-8-16-21-15-23-9L-26-3Q-27 4-23 10Q-16 17-5 10L0 8Z',
   'M0-8Q-6-9-9-16Q-13-24-17-20L-15-12-24-17Q-30-13-23-6Q-34-10-31-3L-23 3Q-33 3-29 10L-17 13Q-10 15-1 8Z',
   'M1-8Q-4-10-8-13L-20-12Q-28-11-28 1Q-28 12-18 14L-5 11 1 7Z',
   'M0-8Q-7-8-12-10L-18-20Q-21-24-24-21L-20-8-29-13Q-33-14-35-10Q-34-6-25 0Q-28 10-17 13L-1 8Z'];
  const defaultPath=props[['relaxed','open','fist','peace'].indexOf(gl)]||props[0];
  const draw=`<path d="${defaultPath}" fill="#f2e9db" stroke="#26202c" stroke-width="2.6"/><path d="M-10-9 Q-13-4-15-1" fill="none" stroke="#a599a1" stroke-width="1.3"/>`;
  finish=`<g transform="${tr(t.x,t.y)} rotate(${round(aa)})">${gen||draw}</g>`;
 }else{
  const faceFront=.55+.45*Math.abs(Math.sin(rad(yaw)));
  const toe=clamp(joint(q.s<0?'toeL':'toeR'),-28,28);
  finish=`<g transform="${tr(t.x,t.y)} rotate(${round(angle+joint(q.id))}) scale(${round(att*faceFront)} 1)"><path d="M-14-14 Q7-15 10-7 Q7 1 19 5 L20 13-16 16Q-21 11-17 3Z" fill="#edb943" stroke="#18141d" stroke-width="3"/><g transform="rotate(${toe} 8 6)"><path d="M6 3 Q25 2 28 11 L27 15 9 15Z" fill="#ffe082" stroke="#1b151d" stroke-width="2"/></g><path d="M-14 11Q2 14 26 11 L27 15Q3 21-16 17Z" fill="#fff3d3" stroke="#28222b" stroke-width="2"/><path d="M3-6L-7-3 M6-2L-5 2" stroke="#fff1d2" stroke-width="2.4" stroke-linecap="round"/></g>`;
 }
 const h1=mix(a,k,.25),h2=mix(a,k,.75),h3=mix(k,t,.68);
 const n=relShip(a,k,6*q.s);
 const h=[h1,h2,h3].map(p=>P(p.x+n.x,p.y+n.y));
 const cuff=mix(k,t,.86);
 const c1=relShip(k,t,q.arm?10:12);
 return `<path d="${main}" fill="${q.arm?'#2d2934':'#28252f'}" stroke="#15131c" stroke-width="3.3" stroke-linejoin="round"/>${line(h,'#66606a',2.4)}${line([plus(cuff,c1),minus(cuff,c1)],q.arm?'#e6b850':'#423e50',q.arm?4:3)}${finish}`;
}
function torso(p,hip,shoulders,front,yaw,limbs){
 const [ls,rs]=shoulders;
 const lift=(id,b)=>{const a=limbs[id].k;return clamp((b.y-a.y)*.18,-4,8)};
 const [u,v]=[P(ls.x,ls.y-lift('lh',ls)),P(rs.x,rs.y-lift('rh',rs))].sort((a,b)=>a.x-b.x);
 const side=.64+.36*Math.abs(Math.cos(rad(yaw)));
 const hw=39*side;
 const left=Math.min(u.x,p.x-28*side),right=Math.max(v.x,p.x+28*side);
 const d=`M${at(left,u.y-4)} Q${at(p.x-18,p.y-32)} ${at(p.x,p.y-22)} Q${at(p.x+18,p.y-32)} ${at(right,v.y-4)} Q${at(right+8,p.y+18)} ${at(hip.x+hw,hip.y-8)} Q${at(hip.x,hip.y+7)} ${at(hip.x-hw,hip.y-8)} Q${at(left-8,p.y+18)} ${at(left,u.y-4)}Z`;
 const bib=front?`<path d="M${at(p.x-29*side,p.y-19)} Q${at(p.x,p.y-7)} ${at(p.x+29*side,p.y-19)} L${at(hip.x+25*side,hip.y-11)} Q${at(hip.x,hip.y-4)} ${at(hip.x-25*side,hip.y-11)}Z" fill="url(#goldShade)" stroke="#65442e" stroke-width="2"/><g transform="${tr((hip.x+p.x)*.5,p.y+18)} scale(${side} 1)"><path d="M-12-4L-13-13-6-7Q0-9 6-7L13-13 12-4Q19 11 0 11Q-19 11-12-4Z" fill="#fff2d6" stroke="#6b4d39" stroke-width="1.6"/><path d="M-5 0h1m8 0h1M-2 4Q0 6 2 4" stroke="#27212a" stroke-width="2" fill="none" stroke-linecap="round"/></g>`:`<path d="M${at(p.x-26*side,p.y-13)} Q${at(p.x,p.y+12)} ${at(p.x+26*side,p.y-13)}" fill="none" stroke="#efbf51" stroke-opacity=".8" stroke-width="5"/><path d="M${at((hip.x+p.x)*.5-2,p.y+13)}v34" stroke="#4d4554" stroke-width="2"/>`;
 return `<path d="M${at(hip.x-hw+4,hip.y-13)}Q${at(hip.x,hip.y-3)} ${at(hip.x+hw-4,hip.y-13)}L${at(hip.x+hw,hip.y+19)} Q${at(hip.x,hip.y+34)} ${at(hip.x-hw,hip.y+19)}Z" fill="#292530" stroke="#17141c" stroke-width="3.1"/><path d="${d}" fill="#35303d" stroke="#17141c" stroke-width="3.8"/>${bib}<path d="M${at(hip.x-hw,hip.y-8)} Q${at(hip.x,hip.y+7)} ${at(hip.x+hw,hip.y-8)}" fill="none" stroke="#211c26" stroke-width="5"/>`;
}
function faceSprites(s,x,y,sx){
 let e=img('eyes-'+s.eyes,x-33,y-16,66,33),m=img('mouth-'+s.mouth,x-18,y+12,36,22);
 if(!e){
 const eyes={
   open:`<ellipse cx="-18" cy="0" rx="7" ry="10" fill="#664246"/><ellipse cx="18" cy="0" rx="7" ry="10" fill="#664246"/><circle cx="-19" cy="-3" r="2" fill="#fff8d8"/><circle cx="17" cy="-3" r="2" fill="#fff8d8"/>`,
   happy:`<path d="M-26 3Q-18-8-10 3M10 3Q18-8 26 3"/>`,
   wink:`<path d="M-26 2Q-18 8-10 2"/><ellipse cx="18" cy="0" rx="7" ry="10" fill="#68474b"/><circle cx="17" cy="-3" r="2" stroke="none" fill="#fff8d8"/>`,
   sleep:`<path d="M-26 1Q-18 8-10 1M10 1Q18 8 26 1"/>`,
   surprised:`<ellipse cx="-18" cy="0" rx="8" ry="10" fill="#fdf1d5"/><ellipse cx="18" cy="0" rx="8" ry="10" fill="#fdf1d5"/><circle cx="-18" cy="0" r="3" fill="#503744"/><circle cx="18" cy="0" r="3" fill="#503744"/>`,
 };
 e=`<g transform="${tr(x,y)} scale(${sx} 1)" stroke="#643e48" fill="none" stroke-width="2.7" stroke-linecap="round">${eyes[s.eyes]}</g>`;
 }
 if(!m){
 const mouths={smile:'<path d="M-6 2 Q0 8 6 2" fill="none"/>',open:'<path d="M-8 0Q0 4 8 0Q8 10 0 11Q-8 11-8 0Z" fill="#ad565c"/>',o:'<ellipse cy="5" ry="5" rx="4" fill="#ad565c"/>',smirk:'<path d="M-6 5 Q1 8 7-1" fill="none"/>'};
 m=`<g transform="${tr(x,y+15)}" stroke="#793b43" stroke-width="2" stroke-linecap="round">${mouths[s.mouth]}</g>`;
 }
 return e+m
}
function headSprite(p,c,hair,yaw){
 const pitch=st.headPitch, a=yaw+st.headYaw, sin=Math.sin(rad(a)), cos=Math.cos(rad(a)), front=cos>-.03;
 const side=.73+.27*Math.abs(cos), x=clamp(sin*18,-18,18), y=clamp(pitch*.31,-11,11);
 const roll=st.headRoll+joint('root')+joint('chest');
 const localHair=hair.map((p,i)=>{const q=rotate(minus(p,c),-roll);return V(clamp(q.x,(i===0?-67:10),(i===0?-10:67)),clamp(q.y,4,50))});
 const hood=`<path d="M-58-23 L-56-74Q-53-80-48-76L-25-59Q0-65 25-59L48-76Q53-80 56-74L58-23Q70-1 57 29Q44 54 0 55Q-44 54-57 29Q-70-1-58-23Z" fill="#2d2832" stroke="#141018" stroke-width="4"/><path d="M-51-62L-34-53-51-39Z M51-62L34-53 51-39Z" fill="#d2a35a" stroke="#473747" stroke-width="2"/><path d="M-59 8Q-57 47-3 49 Q39 48 53 24" fill="none" stroke="#4b414e" stroke-width="3" stroke-linecap="round"/>`;
 const [hl,hr]=localHair;
 const hairSVG=`<path d="M-41-16 Q-56 2 -45 31 Q${at(hl.x,hl.y)} -31 33 M41-16Q56 2 45 31Q${at(hr.x,hr.y)} 31 33" fill="#edb83e" stroke="#6c4a34" stroke-width="2"/>`;
 const native=`<g transform="${tr(x,y)} scale(${round(.74+.26*Math.max(0,cos))} 1)"><path d="M-46-11Q-45-42 0-45Q44-42 46-13L44 14Q41 44 0 47Q-41 43-44 14Z" fill="#f7d8aa" stroke="#583543" stroke-width="2.6"/><ellipse cx="-25" cy="20" rx="6" ry="3" fill="#e89c88"/><ellipse cx="25" cy="20" rx="6" ry="3" fill="#e89c88"/><path d="M-50 4Q-57-33-25-45Q5-55 33-38Q52-27 50 4L43 1 36-14 29-8 23-19 17-8 12-18 3-8-3-21-12-9-20-22-27-8-35-16-42 5Z" fill="url(#hoodShade)" stroke="#67472f" stroke-width="2.6"/><path d="M-39-21Q-30-35-10-39 M11-39Q29-34 34-28" fill="none" stroke="#fff1b7" stroke-width="3" stroke-linecap="round"/>${faceSprites(st,0,9,1)}</g>`;
 const back=`<path d="M-37-23 Q0-43 37-23 L43 7 Q39 38 0 42 Q-39 38-43 7Z" fill="#322c3a" stroke="#4b414e" stroke-width="3"/><path d="M-22 34 Q0 47 22 34M0-29V25" fill="none" stroke="#4d4350" stroke-width="2"/>`;
 const headArt=(cos>.85&&Math.abs(pitch)<20)?img('head',-66,-81,132,142):'';
 const animatedTips=(joint('hairL')||joint('hairR'))?hairSVG:'';
 const face=headArt?`${headArt}${animatedTips}${faceSprites(st,x,10+y,1)}`:(front?`${hood}${hairSVG}${native}`:`${hood}${back}`);
 return `<g transform="${tr(p.x,p.y)} rotate(${round(roll)}) scale(${round(side)} 1)">${face}</g>`;
}
const fineIds=new Set(['lc','rc','le','re','lk','rk','toeL','toeR','hairL','hairR']);
const handleIds={}; 
for(const id of order) {
 const g=document.createElementNS(NS,'g');g.classList.add('handle');g.dataset.handle=id;g.dataset.level=fineIds.has(id)?'fine':'regular';g.setAttribute('role','button');g.setAttribute('aria-label',labels[id]);g.setAttribute('tabindex','0');g.innerHTML='<circle r="19" fill="transparent"/><circle class="rim" r="'+(fineIds.has(id)?5.8:8)+'"/><circle class="dot" r="'+(fineIds.has(id)?1.9:2.6)+'"/>';
 $('handles').append(g);handleIds[id]=g;
}
let geom;
function render(){
 geom=bodyGeometry();
 const {maps,limbs,hipPoints}=geom;
 const p=Object.fromEntries(Object.entries(maps).map(([id,k])=>[id,CP(k)]));
 const front=Math.cos(rad(view))>=0;
 const draw=[{z:p.chest.z+2,html:torso(p.chest,p.hips,[p.lc,p.rc],front,view,limbs)},{z:Math.max(p.chest.z+2,p.head.z+16),html:headSprite(p.head,maps.head,[maps.hairL,maps.hairR],view)}];
 const wires=[];
 const neck=mix(p.head,p.chest,.72);
 const waist=mix(p.chest,p.hips,.55);
 wires.push(line([p.head,neck,p.chest,waist,p.root,p.hips]));
 wires.push(line([p.lc,p.chest,p.rc]),line([CP(hipPoints.lp),p.hips,CP(hipPoints.rp)]));
 for(const k of ['hairL','hairR']) wires.push(line([p.head,p[k]],'#c8ac83',1.25));
 for(const {a,k,t,q} of Object.values(limbs)){
   const aa=CP(a),kk=CP(k),tt=CP(t);
   const z=mix(aa,tt,.65).z;
   draw.push({z:z+(q.arm?1:-1),html:limbSprite(q,[aa,kk,tt],view)});
   wires.push(line([aa,kk,tt]));
   if(!q.arm)wires.push(line([tt,p[q.s<0?'toeL':'toeR']]));
 }
 $('parts').innerHTML=draw.sort((a,b)=>a.z-b.z).map(x=>x.html).join('');
 $('guide').innerHTML=bones?wires.join('')+[neck,waist,CP(hipPoints.lp),CP(hipPoints.rp)].map(p=>circ(p,3.8,'#ffdea0','stroke="#433239" stroke-width="1.2"')).join(''):'';
 for(const [id,el] of Object.entries(handleIds)){
  let pt=p[id];
  if(id==='head')pt=P(pt.x,pt.y-56);
  if(id==='chest')pt=P(pt.x,pt.y+18);
  if(id==='hips')pt=P(pt.x,pt.y+13);
  el.setAttribute('transform',tr(pt.x,pt.y));
  const fine=fineIds.has(id);
  const showFine=bones||selected===id||['lk','rk'].includes(id);
  el.style.display=fine&&!showFine?'none':'';
  el.setAttribute('aria-pressed',String(selected===id));
 }
 $('shadow').setAttribute('cx',p.root.x);
 $('angle-label').textContent='Вид '+view+'°';
 $('viewOut').value=view+'°';$('viewSlider').value=view;
}
function refresh(){
 render();
 $('selected').textContent=labels[selected];
 $('jointLabel').textContent=selected==='head'?'Наклон головы':(['le','re','lk','rk'].includes(selected)?'Направление сгиба':'Локальный наклон');
 $('jointSlider').value=selected==='head'?st.headRoll:joint(selected);
 $('jointSlider').disabled=['lc','rc'].includes(selected);
 $('flip').disabled=!cfg.some(q=>[q.id,q.k].includes(selected));
 [...$('poses').children].forEach((el,k)=>el.classList.toggle('active',k===current));
}
function setMode(m){
 mode=m;
 svg.classList.toggle('turning',m==='turn');
 $('poseMode').setAttribute('aria-pressed',String(m==='pose'));
 $('turnMode').setAttribute('aria-pressed',String(m==='turn'));
 $('mode-help').textContent=m==='turn'?'Проведи по сцене влево или вправо':'Потяни маркеры кистей, стоп или коленей';
}
function setView(y){view=((Math.round(y)+180)%360+360)%360-180;if(view===-180&&y>0)view=180;render()}
function fromEvent(e){return new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse())}
function toWorldDrag(dx,dy){return turn(V(dx,dy,0),-view)}
function movePart(id,dx,dy,init){
 const d=toWorldDrag(dx,dy);
 const newP=plus(init,d);
 if(id==='root'){
  const x=clamp(newP.x,-111,111),y=clamp(newP.y,237,350),z=clamp(newP.z,-80,80),prev=st.world.root;
  const delta=minus(V(x,y,z),prev);
  st.world.root=V(x,y,z);
  for(const k of Object.keys(ends))st.world[k]=plus(st.world[k],delta);
 }else if(id==='head'){
  st.headYaw=clamp(init.x+dx*.84,-65,65);
  st.headPitch=clamp(init.y+dy*.61,-28,28);
  $('headYaw').value=st.headYaw;$('headPitch').value=st.headPitch;
 }else if(id==='chest'||id==='hips'||id==='lc'||id==='rc'){
  const lim=id==='chest'?[42,-84,-16]:id==='hips'?[42,-4,52]:[71,-43,12];
  const s=id==='lc'?-1:id==='rc'?1:0;
  let x=clamp(newP.x,-lim[0],lim[0]);if(s)x=s*Math.max(21,Math.abs(x));
  st.world[id]=V(x,clamp(newP.y,lim[1],lim[2]),clamp(newP.z,-49,49));
 }else if(id==='hairL'||id==='hairR'||id==='toeL'||id==='toeR'){
  st.j[id]=clamp(init.x+dx*.44+dy*.62,-65,65);
 }else{
  st.world[id]=V(clamp(newP.x,-211,211),clamp(newP.y,65,448),clamp(newP.z,-173,173));
 }
 current=-1;refresh();
}
function initial(id){return id==='head'?V(st.headYaw,st.headPitch):st.world[id]??V(joint(id),0)}
function keyedJoint(id,value){
 if(id==='head'){st.headRoll=clamp(value,-45,45);$('headRoll').value=st.headRoll}
 else {
  const b=cfg.find(q=>q.k===id);
  if(b){
   const old=joint(id);
   const a=geom.limbs[b.id].a;
   const dest=st.world[id];
   st.world[id]=plus(a,turn(minus(dest,a),value-old));
  }
  st.j[id]=value;
 }
 current=-1;refresh();
}
svg.addEventListener('pointerdown',e=>{
 if(drag)return;
 const pt=fromEvent(e);
 if(mode==='turn'){drag={pointer:e.pointerId,x:pt.x,view};svg.setPointerCapture(e.pointerId);e.preventDefault();return}
 const el=e.target.closest('[data-handle]');if(!el)return; 
 const id=el.dataset.handle;selected=id;
 drag={pointer:e.pointerId,x:pt.x,y:pt.y,id,init:initial(id)};
 el.focus({preventScroll:true});svg.setPointerCapture(e.pointerId);e.preventDefault();refresh();
});
svg.addEventListener('pointermove',e=>{
 if(drag?.pointer!==e.pointerId)return;
 const pt=fromEvent(e);if(mode==='turn'){setView(drag.view+(pt.x-drag.x)*.82);return}
 movePart(drag.id,pt.x-drag.x,pt.y-drag.y,drag.init)
});
for(const k of ['pointerup','pointercancel','lostpointercapture'])svg.addEventListener(k,e=>{if(drag?.pointer===e.pointerId)drag=null});
svg.addEventListener('focusin',e=>{if(e.target.dataset.handle){selected=e.target.dataset.handle;refresh()}});
svg.addEventListener('keydown',e=>{
 const id=e.target.dataset.handle,v={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];if(!id||!v)return;
 e.preventDefault();if(mode==='turn'){setView(view+v[0]*12);return}
 const n=e.shiftKey?12:4;movePart(id,n*v[0],n*v[1],initial(id))
});
$('skeleton').onclick=()=>{bones=!bones;$('skeleton').setAttribute('aria-pressed',String(bones));refresh()};
$('flip').onclick=()=>{const q=cfg.find(q=>[q.id,q.k].includes(selected));if(q){st.flip[q.id]=!st.flip[q.id];current=-1;refresh()}};
$('reset').onclick=()=>{selected='head';view=0;setMode('pose');reset()};
$('poseMode').onclick=()=>setMode('pose');
$('turnMode').onclick=()=>setMode('turn');
$('viewSlider').oninput=e=>setView(+e.target.value);
$('jointSlider').oninput=e=>keyedJoint(selected,+e.target.value);
for(const el of document.querySelectorAll('[data-angle]'))el.onclick=()=>setView(+el.dataset.angle);
for(const id of opts){
 $(id).oninput=e=>{st[id]=id.startsWith('head')?+e.target.value:e.target.value;current=-1;refresh()};
}
for(const [i,[name]] of presets.entries()){
 const b=document.createElement('button');b.textContent=name;b.onclick=()=>reset(i);$('poses').append(b)
}
reset();
function makeExport(){
 const {maps,limbs,hipPoints}=geom;
 const bonesData=[], parentLoc={};
 function saveBone(name,parent,pos,tip){
  const parPos=parent?parentLoc[parent].pos:V(),parAng=parent?parentLoc[parent].angle:0;
  const delta=rotate(minus(pos,parPos),-parAng);
  const a=tip?Math.atan2(tip.y-pos.y,tip.x-pos.x)*180/Math.PI:parAng;
  const length=tip?magnitude(minus(tip,pos)):0;
  bonesData.push({name,parent:parent||undefined,x:round(delta.x),y:round(-delta.y),z:round(delta.z),rotation:round(parAng-a),length:round(length)});
  parentLoc[name]={pos,angle:a};
 }
 saveBone('root',null,maps.root);
 saveBone('pelvis','root',maps.hips);
 const waist=mix(maps.hips,maps.chest,.5),neck=mix(maps.chest,maps.head,.3);
 saveBone('spine','pelvis',waist,maps.chest);
 saveBone('chest','spine',maps.chest,neck);
 saveBone('neck','chest',neck,maps.head);
 saveBone('head','neck',maps.head,plus(maps.head,turn(rotate(V(0,-36),st.headRoll),st.headYaw)));
 saveBone('hair.l','head',maps.hairL);
 saveBone('hair.r','head',maps.hairR);
 const ik=[];
 for (const q of cfg) {
  const part=(q.arm?'arm':'leg')+(q.s<0?'.l':'.r'), {a,k,t}=limbs[q.id];
  if(q.arm)saveBone(part+'.shoulder','chest',maps[q.s<0?'lc':'rc']);
  else saveBone(part+'.hip','pelvis',hipPoints[q.b]);
  saveBone(part+'.upper',part+(q.arm?'.shoulder':'.hip'),a,k);
  saveBone(part+'.lower',part+'.upper',k,t);
  saveBone(part+'.end',part+'.lower',t);
  if(!q.arm)saveBone(part+'.toe',part+'.end',maps[q.s<0?'toeL':'toeR']);
  saveBone(part+'.target','root',st.world[q.id]);
  saveBone(part+'.pole','root',st.world[q.k]);
  ik.push({name:part,bones:[part+'.upper',part+'.lower'],target:part+'.target',pole:part+'.pole',bendPositive:!st.flip[q.id],softness:0,stretch:false});
 }
 const slots=[
  {name:'eyes',bone:'head',attachment:st.eyes,file:file['eyes-'+st.eyes]??null},
  {name:'mouth',bone:'head',attachment:st.mouth,file:file['mouth-'+st.mouth]??null},
  {name:'hand.l',bone:'arm.l.end',attachment:st.handL,file:file['hand-'+st.handL]??null},
  {name:'hand.r',bone:'arm.r.end',attachment:st.handR,file:file['hand-'+st.handR]??null},
  {name:'hood',bone:'head',attachment:'hood',file:'head'},
 ].map(o=>({...o,file:o.file?'art/'+o.file+'.png':null}));
 return {schema:'pose-studio-rig-v1',note:'Spine-inspired custom data, not a Spine file. Y is up for exported local bones; workspace state uses scene coordinates (Y down).',skeleton:{name:'Студия поз',viewYaw:view,boneCount:bonesData.length},bones:bonesData,slots,ik,pose:st,presets:presets.map(([name,world,controls])=>({name,world,controls}))};
}
$('export').onclick=()=>{
 const link=document.createElement('a'), url=URL.createObjectURL(new Blob([JSON.stringify(makeExport(),null,2)],{type:'application/json'}));
 link.href=url;link.download='pose-studio-rig.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1200);
};
