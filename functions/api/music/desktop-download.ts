// Resolve only an explicitly configured, actually published GitHub installer.
// A missing/private repository or absent asset never yields a broken download button.
type Env={MSS_DESKTOP_RELEASE_REPO?:string;MSS_DESKTOP_RELEASE_TAG?:string};
const json=(body:unknown)=>new Response(JSON.stringify(body),{headers:{'content-type':'application/json; charset=utf-8','cache-control':'public, max-age=60','x-content-type-options':'nosniff'}});
export async function onRequestGet({env}:{env:Env}){
  const repo=(env.MSS_DESKTOP_RELEASE_REPO||'').trim(),tag=(env.MSS_DESKTOP_RELEASE_TAG||'mss-desktop-v0.2.3').trim();
  if(!/^[A-Za-z0-9][A-Za-z0-9_.-]*\/[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(repo)||!/^mss-desktop-v\d+\.\d+\.\d+$/.test(tag))return json({available:false});
  const name='MSS-Desktop-Windows-x64.exe',url=`https://github.com/${repo}/releases/download/${tag}/${name}`;
  try{
    const response=await fetch(`https://api.github.com/repos/${repo}/releases/tags/${tag}`,{headers:{accept:'application/vnd.github+json','user-agent':'MSS Desktop download'},redirect:'error',signal:AbortSignal.timeout(5000)});
    if(!response.ok)return json({available:false});
    const data=await response.json() as {draft?:boolean;prerelease?:boolean;tag_name?:string;assets?:{name:string;state:string;size:number;browser_download_url:string}[]};
    if(data.draft!==false||data.tag_name!==tag||!data.assets?.some(a=>a.name===name&&a.state==='uploaded'&&a.size>0&&a.browser_download_url===url))return json({available:false});
    return json({available:true,url,version:tag.slice('mss-desktop-v'.length),pilot:data.prerelease===true});
  }catch{return json({available:false});}
}
