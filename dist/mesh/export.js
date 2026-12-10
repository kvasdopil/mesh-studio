// Append the editable session to the generated asset archive. Reuse compressed PNG entries.
export async function exportRig(session){
  const response=await fetch('character.zip');if(!response.ok)throw Error('Не удалось загрузить архив');
  const source=new Uint8Array(await response.arrayBuffer()), view=new DataView(source.buffer);
  const end=source.length-22;
  if(view.getUint32(end,true)!==0x06054b50)throw Error('Неверный формат архива');
  const central=view.getUint32(end+16,true),count=view.getUint16(end+10,true);
  const enc=new TextEncoder(),name=enc.encode('session.json'),data=enc.encode(JSON.stringify(session,null,2));
  let crc=-1;for(const byte of data){crc^=byte;for(let b=0;b<8;b++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}crc=(~crc)>>>0;
  function record(directory){
    const size=directory?46:30,array=new Uint8Array(size+name.length),v=new DataView(array.buffer);
    v.setUint32(0,directory?0x02014b50:0x04034b50,true);v.setUint16(4,20,true);
    if(directory)v.setUint16(6,20,true);
    const offset=directory?2:0;
    v.setUint32(14+offset,crc,true);v.setUint32(18+offset,data.length,true);v.setUint32(22+offset,data.length,true);
    v.setUint16(26+offset,name.length,true);array.set(name,size);
    if(directory)v.setUint32(42,central,true);return array;
  }
  const local=record(false),entry=record(true),tail=source.slice(end),v=new DataView(tail.buffer);
  v.setUint16(8,count+1,true);v.setUint16(10,count+1,true);v.setUint32(12,end-central+entry.length,true);
  v.setUint32(16,central+local.length+data.length,true);
  return new Blob([source.slice(0,central),local,data,source.slice(central,end),entry,tail],{type:'application/zip'});
}
export function download(blob,name){
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
