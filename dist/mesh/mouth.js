// Warp only the mouth texture around the lip seam. Below the first syllable,
// fade in the compressed mouth from the exact same fully closed attachment.
export function mouthAnimator(layer,bank){
  const pictures={};
  for(const [name,path] of Object.entries(layer.variants)){
    const data=bank.get(path),canvas=document.createElement('canvas');
    canvas.width=data.width;canvas.height=data.height;canvas.getContext('2d').putImageData(data,0,0);pictures[name]=canvas;
  }
  const {width,height}=pictures.smile,canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d',{willReadFrequently:true}),cache=new Map();
  return (form,value)=>{
    const amount=Math.max(0,Math.min(100,Math.round(value)));
    if(form==='closed'||amount===0)return bank.get(layer.variants.closed);
    if(amount===65)return bank.get(layer.variants[form]);
    const key=form+amount;if(cache.has(key))return cache.get(key);
    const scale=amount<65?.09+.91*amount/65:1+(amount-65)*.003;
    const seam=19, mix=Math.min(1,amount/30), eased=mix*mix*(3-2*mix);
    ctx.clearRect(0,0,width,height);
    ctx.globalAlpha=1-eased;ctx.drawImage(pictures.closed,0,0);
    ctx.globalAlpha=eased;
    ctx.drawImage(pictures[form],0,seam*(1-scale),width,height*scale);
    ctx.globalAlpha=1;
    const img=ctx.getImageData(0,0,width,height);cache.set(key,img);return img;
  };
}
