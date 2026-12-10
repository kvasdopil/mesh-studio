// Linear blend skinning in bind-space coordinates; angles are local FK rotations.
export function pose(rig, angles, headYaw, bodyYaw, controls={}, skins={}) {
  const frame = [];
  for (const [id,parent,bindX,y] of rig.bones) {
    const side=id.slice(-1);
    const front=id.startsWith('toe') && skins['shoe'+side]==='front';
    const x=front?rig.bones.find(b=>b[0]==='foot'+side)[2]:bindX;
    let dx=0,dy=0;
    if(id.startsWith('pupil')){dx=(controls['lookX'+side]||0)*.045;dy=(controls['lookY'+side]||0)*.027;}
    if(id.startsWith('brow'))dy=-(controls['brow'+side]||0)*.038;
    if(id.startsWith('lid'))dy=(controls['lidHeight'+side]||0)*.016;
    const p = frame.find(b => b.id===parent);
    const a=(angles[id]||0)*Math.PI/180+(p?.a||0);
    const X=p?p.X+p.c*(x+dx-p.x)-p.s*(y+dy-p.y):x;
    const Y=p?p.Y+p.s*(x+dx-p.x)+p.c*(y+dy-p.y):y;
    frame.push({id,x,y,X,Y,a,c:Math.cos(a),s:Math.sin(a)});
  }
  const project=(x,y,yaw,depth)=>[192+(x-192)*Math.cos(yaw)+depth*Math.sin(yaw),y];
  const body=bodyYaw*Math.PI/180,head=headYaw*Math.PI/180;
  const meshes=rig.layers.map(layer=>layer.vertices.map(([x,y,u,v,weights],index)=>{
    if(layer.frontWeights && skins[layer.shoeSide?'shoe'+layer.shoeSide:layer.id]==='front')weights=layer.frontWeights[index];
    const bindY=y;
    let X=0,Y=0;
    for(const [i,w] of weights){
      const b=frame[i];
      X+=w*(b.X+b.c*(x-b.x)-b.s*(y-b.y));
      Y+=w*(b.Y+b.s*(x-b.x)+b.c*(y-b.y));
    }
    const face=layer.face||layer.id==='head', hair=layer.id==='hair'||layer.strand;
    const depth=face?8+16*Math.exp(-((x-192)**2/480+(bindY-119)**2/680)):hair?-9:layer.id==='body'?10:4;
    const [px,py]=project(X,Y,body,depth);
    if(face||hair) return [px+(X-192)*(Math.cos(head)-1)+depth*Math.sin(head),py];
    return [px,py];
  }));
  return {meshes,bones:frame.map(b=>{
    const facial=/^(lid|brow|pupil|jaw)/.test(b.id);
    const depth=facial?8+16*Math.exp(-((b.x-192)**2/480+(b.y-119)**2/680)):4;
    const pt=project(b.X,b.Y,body,depth);
    if(facial)pt[0]+=(b.X-192)*(Math.cos(head)-1)+depth*Math.sin(head);
    return pt;
  })};
}

// Scan-convert UV triangles into one RGBA buffer. Half-open horizontal spans
// let neighboring triangles meet exactly without antialiased clipping seams.
export function raster(ctx,rig,textures,meshes,enabled,camera={x:0,y:0,w:rig.width},apertures=[],skins={}){
  const {width,height}=ctx.canvas, scale=width/camera.w;
  const output=ctx.createImageData(width,height), dst=output.data;
  const stencil=new Uint8Array(width*height);
  for(const [k,layer] of rig.layers.entries()){
    if(!enabled.has(layer.id))continue;
    const tex=textures[k], src=tex.data, points=meshes[k];
    const mask=apertures[k]?.data, iris=layer.id.startsWith('pupil'), eye=layer.id.endsWith('L')?1:2;
    for(const ids of layer.variantTriangles?.[skins[layer.id]]||layer.triangles){
      const q=ids.map(i=>[(points[i][0]-camera.x)*scale,(points[i][1]-camera.y)*scale,layer.vertices[i][2]*(tex.width-1),layer.vertices[i][3]*(tex.height-1)]);
      q.sort((a,b)=>a[1]-b[1]);
      const [a,b,c]=q;
      for(let y=Math.max(0,Math.ceil(a[1]-.5));y<Math.min(height,Math.ceil(c[1]-.5));y++){
        const sy=y+.5, lo=sy<b[1]?a:b, hi=sy<b[1]?b:c;
        const t=(sy-a[1])/(c[1]-a[1]), s=(sy-lo[1])/(hi[1]-lo[1]);
        let x0=a[0]+t*(c[0]-a[0]),x1=lo[0]+s*(hi[0]-lo[0]);
        let u=a[2]+t*(c[2]-a[2]),v=a[3]+t*(c[3]-a[3]);
        let U=lo[2]+s*(hi[2]-lo[2]),V=lo[3]+s*(hi[3]-lo[3]);
        if(x1<x0){[x0,x1]=[x1,x0];[u,U]=[U,u];[v,V]=[V,v];}
        const du=(U-u)/(x1-x0),dv=(V-v)/(x1-x0);
        const start=Math.max(0,Math.ceil(x0-.5)),end=Math.min(width,Math.ceil(x1-.5));
        u+=(start+.5-x0)*du;v+=(start+.5-x0)*dv;
        for(let x=start;x<end;x++,u+=du,v+=dv){
          const off=4*(Math.round(v)*tex.width+Math.round(u));
          const dest=y*width+x;
          if(mask && mask[off+3]>127)stencil[dest]=eye;
          if(iris && stencil[dest]!==eye)continue;
          const alpha=src[off+3];
          if(alpha){
            const i=4*(y*width+x);
            if(alpha===255||dst[i+3]===0){dst[i]=src[off];dst[i+1]=src[off+1];dst[i+2]=src[off+2];dst[i+3]=alpha;}
            else {
              const back=dst[i+3]*(1-alpha/255),sum=alpha+back;
              for(let ch=0;ch<3;ch++)dst[i+ch]=(src[off+ch]*alpha+dst[i+ch]*back)/sum;
              dst[i+3]=sum;
            }
          }
        }
      }
    }
  }
  ctx.putImageData(output,0,0);
}
