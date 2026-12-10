// Lip, gaze and head tracks share phrase boundaries; each has its own timing.
const duration=7.4;
const syllables=[
  [0,0],[.34,0],[.44,51],[.56,17],[.68,66],[.82,24],[.95,0],[1.08,0],
  [1.2,82],[1.38,63],[1.52,0],[1.74,0],[1.86,42],[2,12],[2.17,62],[2.36,0],
  [2.88,0],[3.02,41],[3.16,8],[3.28,74],[3.51,35],[3.64,0],[3.82,0],
  [3.94,45],[4.06,18],[4.22,57],[4.42,0],[4.89,0],
  [5.02,32],[5.18,63],[5.34,0],[5.49,0],[5.62,80],[5.86,69],[6.01,0],
  [6.15,0],[6.27,38],[6.43,18],[6.55,49],[6.78,0],[duration,0]
];
const gaze=[[0,0],[.27,0],[.57,-62],[1.76,-62],[2.13,-22],[2.65,-22],[3.02,55],[4.36,55],[4.75,23],[5.52,23],[5.88,-32],[6.46,-32],[7.08,0],[duration,0]];
const gazeY=[[0,0],[.3,0],[.61,-13],[1.8,-13],[2.3,5],[3.1,-8],[4.3,-8],[4.8,12],[5.58,12],[6.1,-6],[6.7,-6],[7.2,0],[duration,0]];
const tilt=[[0,0],[.24,0],[.63,-4],[1.12,-4],[1.38,-1],[1.67,-3],[2.17,-2],[2.48,0],[2.78,0],[3.22,5],[3.56,2],[3.85,4],[4.25,3],[4.64,1],[5.05,2],[5.51,-1],[5.86,-4],[6.19,-1],[6.48,-2],[6.92,0],[duration,0]];
function at(track,time){
  const t=((time%duration)+duration)%duration;
  const i=track.findIndex(([end])=>end>t);
  if(i<=0)return track[0][1];
  const [x,a]=track[i-1],[y,b]=track[i],f=(t-x)/(y-x);
  return a+(b-a)*f*f*(3-2*f);
}
export function speak(time,state){
  const t=time%duration, turn=d=>at(tilt,time-d), head=turn(0);
  const drag=(delay,gain)=>(turn(delay)-head)*gain;
  Object.assign(state.angles,{
    neck:head,spine:.29*turn(.19),hairBack:drag(.26,1.04),
    lockL:drag(.14,1.52),lockR:drag(.22,1.36),
    bowKnot:drag(.065,.55),bowL:drag(.085,2.7)-drag(.21,.82),
    bowR:drag(.12,2.65)-drag(.25,.86)
  });
  for(const side of ['L','R']){
    state.controls['lookX'+side]=at(gaze,time);
    state.controls['lookY'+side]=at(gazeY,time);
    state.skins['lid'+side]=(t>2.5&&t<2.65)||(t>4.65&&t<4.79)?'closed':'open';
  }
  state.controls.jaw=at(syllables,time);
  state.skins.mouth=((t>1.02&&t<1.65)||(t>3.17&&t<3.74)||(t>5.42&&t<6.07))?'oh':'smile';
  state.head+=at(gaze,time)*.078;
  return state;
}
