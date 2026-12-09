/** Guest evidence stays in the private report, separate from match history and spectator photos. */
export const MAX_GUEST_PHOTOS=3;
export const MAX_GUEST_PHOTO_BASE64=200_000;
export const MAX_GUEST_REPORT_REQUEST=700_000;
export type GuestPhoto={jpeg:string};
export function validateGuestPhotos(input:unknown):GuestPhoto[]{
 if(input==null)return [];
 if(!Array.isArray(input)||input.length>MAX_GUEST_PHOTOS)throw Error('Trois justificatifs maximum.');
 return input.map(value=>{
  const jpeg=value?.jpeg;
  if(typeof jpeg!=='string'||jpeg.length>MAX_GUEST_PHOTO_BASE64||jpeg.length<8||jpeg.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(jpeg))throw Error('Justificatif JPEG invalide ou trop volumineux.');
  const bytes=atob(jpeg);
  if(bytes.length<4||bytes.charCodeAt(0)!==255||bytes.charCodeAt(1)!==216||bytes.charCodeAt(2)!==255||bytes.charCodeAt(bytes.length-2)!==255||bytes.charCodeAt(bytes.length-1)!==217)throw Error('Seules les images JPEG sont acceptées.');
  // Check frame size before sending bytes to browser decoders; accept baseline and progressive JPEG.
  let offset=2,found=false;
  while(offset+4<=bytes.length){
   if(bytes.charCodeAt(offset++)!==255)break;
   while(bytes.charCodeAt(offset)===255)offset++;
   const marker=bytes.charCodeAt(offset++);
   if(marker===0xda||marker===0xd9)break;
   const size=bytes.charCodeAt(offset)*256+bytes.charCodeAt(offset+1);
   if(!Number.isFinite(size)||size<2||offset+size>bytes.length)break;
   if(marker===0xc0||marker===0xc1||marker===0xc2){
    if(size<8)break;
    const h=bytes.charCodeAt(offset+3)*256+bytes.charCodeAt(offset+4),w=bytes.charCodeAt(offset+5)*256+bytes.charCodeAt(offset+6);
    if(!w||!h||w>1600||h>1600)throw Error('Dimensions du justificatif invalides (1600 px maximum).');
    found=true;break;
   }
   offset+=size;
  }
  if(!found)throw Error('En-tête JPEG invalide.');
  return {jpeg};
 });
}
