// Resolve only an explicitly configured, actually published GitHub installer.
// A missing/private repository or absent asset never yields a broken download button.
type Env={MSS_DESKTOP_RELEASE_REPO?:string;MSS_DESKTOP_RELEASE_TAG?:string};
type Release={draft?:boolean;prerelease?:boolean;tag_name?:string;assets?:{name:string;state:string;size:number;browser_download_url:string}[]};
const REVISION='P20-V42';
const json=(body:Record<string,unknown>)=>new Response(JSON.stringify({...body,revision:REVISION}),{headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','x-mss-music-revision':REVISION}});
const tagPattern=/^mss-desktop-v\d+\.\d+\.\d+$/;
const name='MSS-Desktop-Windows-x64.exe';
function validateRelease(repo:string,r:Release){
  const tag=r?.tag_name;
  if(r?.draft!==false||typeof tag!=='string'||!tagPattern.test(tag))return null;
  const url=`https://github.com/${repo}/releases/download/${tag}/${name}`;
  if(!r.assets?.some(a=>a.name===name&&a.state==='uploaded'&&a.size>0&&a.browser_download_url===url))return null;
  return {available:true,url,version:tag.slice('mss-desktop-v'.length),pilot:r.prerelease===true};
}
function versionOrder(a:string,b:string){const aa=a.split('.').map(Number),bb=b.split('.').map(Number);for(let i=0;i<3;i++){if(aa[i]!==bb[i])return bb[i]-aa[i];}return 0;}
export async function onRequestGet({env}:{env:Env}){
  const repo=(env.MSS_DESKTOP_RELEASE_REPO||'').trim(),tag=(env.MSS_DESKTOP_RELEASE_TAG||'').trim();
  if(!/^[A-Za-z0-9][A-Za-z0-9_.-]*\/[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(repo)||(tag&&!tagPattern.test(tag)))return json({available:false,status:'not-configured'});
  try{
    const path=tag?`tags/${tag}`:'?per_page=30';
    const response=await fetch(`https://api.github.com/repos/${repo}/releases${tag?'/':''}${path}`,{headers:{accept:'application/vnd.github+json','user-agent':'MSS Desktop download'},redirect:'manual',signal:AbortSignal.timeout(5000)});
    // Do not follow redirects, including on legacy Workers compatibility dates.
    if(response.status>=300&&response.status<400)return json({available:false,status:'unavailable',reason:'github-redirect',githubHttp:response.status});
    if(!response.ok)return json({available:false,status:response.status===404?'not-published':'unavailable',githubHttp:response.status});
    const data=await response.json();
    if(tag){const result=data?.tag_name===tag?validateRelease(repo,data):null;return json(result?{...result,status:'ready'}:{available:false,status:'not-published'});}
    // Include prereleases, but only real uploaded MSS installers. Prefer newest numeric version.
    if(!Array.isArray(data))return json({available:false,status:'unavailable'});
    const candidates=data.map((r:Release)=>validateRelease(repo,r)).filter((r):r is NonNullable<ReturnType<typeof validateRelease>>=>r!==null).sort((a,b)=>versionOrder(a.version,b.version));
    return json(candidates[0]?{...candidates[0],status:'ready'}:{available:false,status:'not-published'});
  }catch{return json({available:false,status:'unavailable',reason:'github-transport'});}
}
