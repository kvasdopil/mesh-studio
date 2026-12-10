
const svg=document.getElementById('stage'), $=id=>document.getElementById(id);
const defs=[
 {id:'lh',label:'Кисть слева на экране',base:P(-47,-56),length:[66,63],side:1,arm:true},
 {id:'rh',label:'Кисть справа на экране',base:P(47,-56),length:[66,63],side:-1,arm:true},
 {id:'lf',label:'Стопа слева на экране',base:P(-23,50),length:[90,87],side:1},
 {id:'rf',label:'Стопа справа на экране',base:P(23,50),length:[90,87],side:-1},
];
const labels={root:'Корпус',...Object.fromEntries(defs.map(o=>[o.id,o.label]))};
const poses={
 neutral:[[240,247],[134,289],[346,289],[195,460],[285,460]],
 wave:[[241,248],[134,291],[363,147],[194,462],[285,460]],
 dance:[[229,251],[105,174],[355,197],[163,451],[340,387]],
 step:[[244,247],[180,267],[314,300],[158,420],[300,461]],
};
let targets,sides,selected='rh',show=false,drag;
const ns='http://www.w3.org/2000/svg';
function el(tag, attrs, parent){const k=document.createElementNS(ns,tag);for(const [a,b] of Object.entries(attrs))k.setAttribute(a,b);parent?.append(k);return k}
const rig={};
for(const o of defs){
 const g=el('g',{},$(o.arm?'arms':'legs'));
 const path=el('path',{fill:o.arm?'#4cacc9':'#39466f',stroke:'#18253d','stroke-width':3,'stroke-linejoin':'round'},g);
 const seam=el('path',{fill:'none',stroke:o.arm?'#b4edf0':'#7187b4','stroke-width':2,'stroke-opacity':.6,'stroke-linecap':'round'},g);
 const end=el('g',{},g);
 if(o.arm){el('path',{d:'M-10-10 L5-9 Q16-9 16-2 Q17 7 11 11 L-1 13 Q-8 12-10 5Z',fill:'#ffe08c',stroke:'#292d40','stroke-width':2.5},end);el('path',{d:'M-9-9L-4-10L-1 11-7 12Z',fill:'#266f9c'},end)}
 else{el('path',{d:'M-12-9 L5-11 Q8-6 7 0 L18 2 Q24 4 24 11 L-13 11 Q-17 10-16 4Z',fill:'#ffcf69',stroke:'#282d41','stroke-width':2.5},end);el('path',{d:'M-14 8H23',stroke:'#826241','stroke-width':3},end)}
 const line=el('path',{fill:'none',stroke:'#fff0af','stroke-width':2.25,'stroke-linejoin':'round'},$('bones'));
 const joint=el('circle',{r:5,fill:'#fff0af',stroke:'#213352','stroke-width':1.5},$('bones'));
 rig[o.id]={path,seam,end,line,joint};
}
const handles={};
for(const id of ['root','lh','rh','lf','rf']){
 const g=el('g',{class:'handle','data-handle':id,role:'button',tabindex:'0','aria-label':labels[id],'aria-pressed':'false'},$('handles'));
 el('circle',{r:24,fill:'transparent'},g);el('circle',{r:id==='root'?8:10,class:'rim'},g);el('circle',{r:3,class:'dot'},g);
 handles[id]=g;
}
const floor=474;
function setPose(name){targets=Object.fromEntries(['root','lh','rh','lf','rf'].map((id,i)=>[id,P(...poses[name][i])]));sides=Object.fromEntries(defs.map(o=>[o.id,o.side]));render()}
function render(){
 const root=targets.root;
 $('trunk').setAttribute('transform',`translate(${root.x} ${root.y})`);
 $('shadow').setAttribute('cx',root.x);
 handles.root.setAttribute('transform',`translate(${root.x} ${root.y})`);
 for(const o of defs){
  const chain=solve(add(root,o.base),targets[o.id],...o.length,sides[o.id],o.arm?2.65:2.55);
  const [a,b,c]=chain,k=rig[o.id],u=unit(sub(c,b)),n=perp(u);
  k.path.setAttribute('d',skin(chain,o.arm?[16,13,9]:[19,14,9]));
  const s=mul(n,5*(o.id[0]==='l'?1:-1));
  k.seam.setAttribute('d',`M${pstr(add(mid(b,c,.22),s))} L${pstr(add(mid(b,c,.86),s))}`);
  const angle=o.arm?Math.atan2(u.y,u.x)*180/Math.PI:clamp((c.x-b.x)*.65,-20,20);
  const flip=!o.arm&&o.id==='lf'?-1:1;
  k.end.setAttribute('transform',`translate(${c.x} ${c.y}) rotate(${angle}) scale(${flip} 1)`);
  k.line.setAttribute('d',`M${pstr(root)} L${pstr(a)}L${pstr(b)}L${pstr(c)}`);
  k.joint.setAttribute('cx',b.x);k.joint.setAttribute('cy',b.y);
  handles[o.id].setAttribute('transform',`translate(${c.x} ${c.y})`);
 }
 $('bones').style.display=show?'':'none';
}
function select(id){selected=id;for(const [k,g] of Object.entries(handles))g.setAttribute('aria-pressed',String(k===id));$('selected').textContent='Выбрано: '+labels[id].toLowerCase();$('flip').disabled=id==='root'}
function fromEvent(e){const p=new DOMPoint(e.clientX,e.clientY);return p.matrixTransform(svg.getScreenCTM().inverse())}
function move(id,p){targets[id]=id==='root'?P(clamp(p.x,115,365),clamp(p.y,177,351)):P(clamp(p.x,30,450),clamp(p.y,70,floor-12));render()}
svg.addEventListener('pointerdown',e=>{const h=e.target.closest('[data-handle]');if(!h||drag)return;e.preventDefault();const id=h.dataset.handle;const pt=fromEvent(e);const actual=h.transform.baseVal.getItem(0).matrix;drag={id,pid:e.pointerId,offset:P(actual.e-pt.x,actual.f-pt.y)};select(id);h.focus({preventScroll:true});svg.setPointerCapture(e.pointerId)});
svg.addEventListener('pointermove',e=>{if(drag?.pid===e.pointerId)move(drag.id,add(fromEvent(e),drag.offset))});
for(const k of ['pointerup','pointercancel','lostpointercapture'])svg.addEventListener(k,e=>{if(drag?.pid===e.pointerId)drag=null});
svg.addEventListener('focusin',e=>{if(e.target.dataset.handle)select(e.target.dataset.handle)});
svg.addEventListener('keydown',e=>{const id=e.target.dataset.handle;if(!id)return;const dir={ArrowUp:P(0,-1),ArrowDown:P(0,1),ArrowLeft:P(-1,0),ArrowRight:P(1,0)}[e.key];if(!dir)return;e.preventDefault();const m=handles[id].transform.baseVal.getItem(0).matrix;move(id,add(P(m.e,m.f),mul(dir,e.shiftKey?12:3)))});
$('flip').onclick=()=>{if(selected!=='root'){sides[selected]*=-1;render()}};
$('reset').onclick=()=>setPose('neutral');
$('skeleton').onclick=()=>{show=!show;$('skeleton').setAttribute('aria-pressed',String(show));$('skeleton').textContent=show?'Скрыть кости':'Показать кости';render()};
document.querySelectorAll('[data-pose]').forEach(b=>b.onclick=()=>setPose(b.dataset.pose));
setPose('neutral');select('rh');
