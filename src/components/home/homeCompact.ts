/** Short touch landscapes only; use the height remaining with the toolbar open
 * so opening/closing either bar cannot switch layout or reset the carousel. */
export function isCompactHomeViewport(width:number,height:number,device:string,touch:boolean):boolean {
  const availableHeight = height - 50;
  return width > height && height > 0 && width <= 1180 && availableHeight <= 490
    && device !== "tv" && touch;
}
