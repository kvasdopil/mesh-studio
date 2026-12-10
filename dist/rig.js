
const P=(x,y)=>({x,y}),add=(a,b)=>P(a.x+b.x,a.y+b.y),sub=(a,b)=>P(a.x-b.x,a.y-b.y),mul=(a,n)=>P(a.x*n,a.y*n),len=a=>Math.hypot(a.x,a.y),unit=a=>len(a)<1e-8?P(1,0):mul(a,1/len(a)),perp=a=>P(-a.y,a.x),mid=(a,b,t=.5)=>add(mul(a,1-t),mul(b,t)),dist=(a,b)=>len(sub(a,b)),clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
function solve(base,target,l1,l2,side,maxBend=2.65){
 const delta=sub(target,base), u=unit(delta);
 const reach=Math.sqrt(l1*l1+l2*l2+2*l1*l2*Math.cos(maxBend));
 const d=clamp(len(delta),Math.max(Math.abs(l1-l2)+.01,reach),l1+l2-.08);
 const a=(l1*l1-l2*l2+d*d)/(2*d),h=Math.sqrt(Math.max(0,l1*l1-a*a));
 return [base,add(base,add(mul(u,a),mul(perp(u),h*side))),add(base,mul(u,d))];
}
const pstr=p=>`${p.x.toFixed(2)},${p.y.toFixed(2)}`;
function skin([a,b,c],[r0,r1,r2]){
 const n0=perp(unit(sub(b,a))),n1=perp(unit(sub(c,b)));
 const s=(p,n,r)=>add(p,mul(n,r));
 const side=k=>[s(a,n0,k*r0),s(b,n0,k*r1),s(b,n1,k*r1),s(c,n1,k*r2)];
 const [a0,b0,b1,c1]=side(1),[aa0,bb0,bb1,cc1]=side(-1);
 const smooth=(x,y,z)=>` L${pstr(mid(x,y,.76))} Q${pstr(mid(y,z))} ${pstr(mid(z,sideEnd(z),.18))}`;
 function sideEnd(z){return z===b1?c1:aa0}
 const d=`M${pstr(a0)}${smooth(a0,b0,b1)} L${pstr(c1)} Q${pstr(add(c,mul(unit(sub(c,b)),r2)))} ${pstr(cc1)}${smooth(cc1,bb1,bb0)} L${pstr(aa0)} Q${pstr(a)} ${pstr(a0)}Z`;
 return d;
}
if(typeof module!=='undefined')module.exports={P,solve,dist,skin};
