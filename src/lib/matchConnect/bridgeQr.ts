/** Decode a user-selected image locally; no upload and no storage. */
export async function readBridgeQr(file:File):Promise<string>{
 if(!file.type.startsWith('image/')||file.size>8*1024*1024)throw Error('Image de QR invalide (8 Mo maximum).');
 const url=URL.createObjectURL(file);
 try{
  const image=new Image();await new Promise<void>((ok,no)=>{image.onload=()=>ok();image.onerror=()=>no(Error('Image illisible.'));image.src=url;});
  if(!image.naturalWidth||!image.naturalHeight||image.naturalWidth*image.naturalHeight>30000000)throw Error('Image trop grande.');
  const canvas=document.createElement('canvas'),scale=Math.min(1,1800/Math.max(image.naturalWidth,image.naturalHeight));
  canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('Lecture QR indisponible.');
  ctx.drawImage(image,0,0,canvas.width,canvas.height);const data=ctx.getImageData(0,0,canvas.width,canvas.height);
  const {default:decode}=await import('jsqr');const qr=decode(data.data,data.width,data.height,{inversionAttempts:'attemptBoth'});
  if(!qr?.data)throw Error('QR non reconnu. Cadre uniquement le QR privé.');return qr.data;
 }finally{URL.revokeObjectURL(url);}
}
