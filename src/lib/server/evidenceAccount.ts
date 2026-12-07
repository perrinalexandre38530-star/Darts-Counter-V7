/** Account-bound permissions for competition evidence. The server verifies each Supabase session. */
const UUID = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
export type VerifiedEvidenceUser = { id: string; email: string };
export async function verifyEvidenceAccount(env:any, request:Request):Promise<VerifiedEvidenceUser|null>{
  const authorization=String(request.headers.get('authorization')||'');
  if(!/^Bearer [A-Za-z0-9._-]{30,8192}$/.test(authorization))return null;
  const url=String(env?.SUPABASE_URL||'').trim().replace(/\/+$/,'');
  const apiKey=String(env?.SUPABASE_ANON_KEY||'').trim();
  // Refuse to send bearer JWTs to misconfigured or untrusted hosts.
  let parsed:URL;
  try { parsed=new URL(url); } catch{return null;}
  if(parsed.protocol!=='https:' || !/^[a-z0-9-]+\.supabase\.co$/i.test(parsed.hostname) || !apiKey)return null;
  try{
    const response=await fetch(`${url}/auth/v1/user`,{method:'GET',headers:{authorization,apikey:apiKey,'accept':'application/json'},cache:'no-store',signal:AbortSignal.timeout(5500)});
    if(!response.ok)return null;
    const user=await response.json();
    const id=String(user?.id||'');if(!UUID.test(id))return null;
    return {id:id.toLowerCase(),email:String(user?.email||'').slice(0,200)};
  }catch{return null;}
}
