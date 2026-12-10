import fs from 'node:fs';
import assert from 'node:assert/strict';
const folder=new URL('../dist/mesh/',import.meta.url);
const rig=JSON.parse(fs.readFileSync(new URL('rig.json',folder)));
const source=fs.readFileSync(new URL('engine.js',folder));
const {pose}=await import('data:text/javascript;base64,'+source.toString('base64'));
const report={bones:rig.bones.length,attachments:rig.layers.length,shoes:{},combinations:0,maximumWeightError:0};
for(const l of rig.layers)for(const weights of [l.vertices.map(v=>v[4]),l.frontWeights||[]]){
  for(const row of weights){
    assert(row.every(([i,w])=>rig.bones[i]&&w>=0&&w<=1));
    report.maximumWeightError=Math.max(report.maximumWeightError,Math.abs(row.reduce((n,[,w])=>n+w,0)-1));
  }
}
assert(report.maximumWeightError<1e-8);
for(const side of 'LR')for(const variant of ['side','front']){
  const id='shoe'+side,mesh=rig.layers.find(l=>l.id===id),k=rig.layers.indexOf(mesh);
  const weights=variant==='front'?mesh.frontWeights:mesh.vertices.map(v=>v[4]);
  const toe=rig.bones.findIndex(b=>b[0]==='toe'+side),foot=rig.bones.findIndex(b=>b[0]==='foot'+side);
  const mixed=weights.filter(row=>[toe,foot].every(b=>row.some(([i,w])=>i===b&&w>0))).length;
  const triangles=mesh.variantTriangles[variant];
  let minArea=Infinity;
  for(const ankle of [-80,0,80])for(const tip of [-80,0,80]){
    const points=pose(rig,{['foot'+side]:ankle,['toe'+side]:tip},0,0,{}, {[id]:variant}).meshes[k];
    for(const tri of triangles){const [a,b,c]=tri.map(i=>points[i]);
      const area=((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))/2;
      minArea=Math.min(area,minArea);
    }
    report.combinations++;
  }
  assert(minArea>0&&mixed>0);report.shoes[id+'-'+variant]={mixedFootToe:mixed,triangles:triangles.length,minSignedArea:minArea};
}
fs.mkdirSync(new URL('../mesh-review/',import.meta.url),{recursive:true});
fs.writeFileSync(new URL('../mesh-review/articulation.json',import.meta.url),JSON.stringify(report,null,2));
console.log(report);
