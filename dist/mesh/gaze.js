export function gazePad(element,center,onChange){
  const clamp=n=>Math.max(-100,Math.min(100,Math.round(n)));
  let x=0,y=0,active=null;
  function pointer(event){
    const box=element.getBoundingClientRect(),px=(event.clientX-box.left)/box.width,py=(event.clientY-box.top)/box.height;
    onChange(clamp(px*200-100),clamp(py*200-100));
  }
  element.onpointerdown=e=>{if(active!==null||e.button!==0)return;active=e.pointerId;element.focus({preventScroll:true});element.setPointerCapture(active);pointer(e)};
  element.onpointermove=e=>{if(e.pointerId===active)pointer(e)};
  element.onlostpointercapture=()=>{active=null};
  element.onkeydown=e=>{
    const d=e.shiftKey?20:5,moves={ArrowLeft:[-d,0],ArrowRight:[d,0],ArrowUp:[0,-d],ArrowDown:[0,d]};
    if(e.key==='Home'){e.preventDefault();onChange(0,0)}
    else if(moves[e.key]){e.preventDefault();const [dx,dy]=moves[e.key];onChange(clamp(x+dx),clamp(y+dy))}
  };
  center.onclick=()=>onChange(0,0);
  return controls=>{
    const left=[controls.lookXL||0,controls.lookYL||0],right=[controls.lookXR||0,controls.lookYR||0];
    x=(left[0]+right[0])/2;y=(left[1]+right[1])/2;
    for(const [dot,coords] of [[element.children[0],[x,y]],[element.children[1],left],[element.children[2],right]]){
      dot.style.left=(50+coords[0]/2)+'%';dot.style.top=(50+coords[1]/2)+'%';
    }
    element.dataset.x=Math.round(x);element.dataset.y=Math.round(y);
    element.setAttribute('aria-label','Направление взгляда. По горизонтали '+Math.round(x)+'%, по вертикали '+Math.round(y)+'%');
  };
}
