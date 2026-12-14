/** Official YouTube iframe: at least 200 × 200 CSS pixels. A short ticker
 * gets a non-playing launcher instead; neither variant may leave the header. */
export const YOUTUBE_DOCK_WIDTH = 208;
export const YOUTUBE_DOCK_HEIGHT = 234;
export type DockRect = {left:number;right:number;top:number;bottom:number};
export type YoutubeDockPosition = {top:number;left:number;width:number;height:number;mode:'video'|'preview'};

export function placeYoutubeHeaderDock(header:DockRect, obstacles:DockRect[], viewport:DockRect):YoutubeDockPosition|null {
  const gap = 4;
  const minTop = Math.ceil(Math.max(header.top,viewport.top)+gap);
  const maxBottom = Math.floor(Math.min(header.bottom,viewport.bottom)-gap);
  const minLeft = Math.ceil(Math.max(header.left,viewport.left)+gap);
  const maxRight = Math.floor(Math.min(header.right,viewport.right)-gap);
  const availableHeight = maxBottom-minTop;
  const availableWidth = maxRight-minLeft;
  if(availableHeight<26||availableWidth<42)return null;
  function place(width:number,height:number,mode:YoutubeDockPosition['mode']):YoutubeDockPosition|null {
    if(height>availableHeight||width>availableWidth)return null;
    const top=minTop+Math.floor((availableHeight-height)/2);
    let right=maxRight;
    const relevant=obstacles.filter(r=>r.bottom>top-gap&&r.top<top+height+gap);
    for(let i=0;i<=relevant.length;i++){
      const left=right-width;
      if(left<minLeft)return null;
      const collisions=relevant.filter(r=>r.right+gap>left&&r.left-gap<right);
      if(!collisions.length)return {top,left,width,height,mode};
      right=Math.floor(Math.min(...collisions.map(r=>r.left-gap)));
    }
    return null;
  }
  const official=place(YOUTUBE_DOCK_WIDTH,YOUTUBE_DOCK_HEIGHT,'video');
  if(official)return official;
  // Fit a 16:9 thumbnail, capped at 104 × 58, then progressively reduce
  // for narrow headers. A thumbnail is never an iframe or an audio player.
  const maxWidth=Math.min(104,availableWidth,Math.floor(availableHeight*16/9));
  for(let width=maxWidth;width>=46;width--){
    const result=place(width,Math.round(width*9/16),'preview');
    if(result)return result;
  }
  return place(42,26,'preview');
}
