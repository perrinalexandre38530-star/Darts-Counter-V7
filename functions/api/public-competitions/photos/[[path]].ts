/** P34: retired V71 flattened API path. Do not serve private evidence without a tournament ID.
 * The supported endpoint is /api/public-competitions/:id/photos/:photoId.
 */
const deny = async () => new Response(JSON.stringify({ok:false,error:'Identifiant de tournoi obligatoire.'}),{
  status:404,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'},
});
export const onRequestGet:PagesFunction=deny;
export const onRequestPost:PagesFunction=deny;
export const onRequestPut:PagesFunction=deny;
export const onRequestPatch:PagesFunction=deny;
export const onRequestDelete:PagesFunction=deny;
