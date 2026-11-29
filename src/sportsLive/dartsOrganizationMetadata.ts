/** Explicit, provider-published organization references; no inferred memberships. */
export type DartsOrganizationRef = {kind:"federation"|"league"|"club"; id?:string; name:string; countryCode?:string; regionLabel?:string; logoUrl?:string; websiteUrl?:string};
export function directoryHttps(value:unknown):string|undefined {
  if(typeof value!=="string" || value.length>600)return undefined;
  try{const u=new URL(value);return u.protocol==="https:"&&!u.username&&!u.password?u.href:undefined;}catch{return undefined;}
}
export function normalizeDartsOrganizations(value:unknown,allowUrl:(v:unknown)=>string|undefined=directoryHttps):DartsOrganizationRef[]{
  if(!Array.isArray(value))return [];
  const text=(v:unknown,n=140)=>typeof v==="string"?v.trim().slice(0,n):"";
  const out:DartsOrganizationRef[]=[],seen=new Set<string>();
  for(const row of value.slice(0,32)){
    if(!row||!['federation','league','club'].includes(row.kind))continue;
    const name=text(row.name),id=text(row.id,100),cc=text(row.countryCode,8).toUpperCase(),regionLabel=text(row.regionLabel);
    if(!name||name==='—'||name==='-')continue;
    const countryCode=/^[A-Z]{2}$/.test(cc)?cc:undefined;
    const key=JSON.stringify([row.kind,id||name.toLowerCase(),id?'':countryCode,id?'':regionLabel]);if(seen.has(key))continue;seen.add(key);
    out.push({kind:row.kind,name,id:id||undefined,countryCode,regionLabel:regionLabel||undefined,logoUrl:allowUrl(row.logoUrl),websiteUrl:allowUrl(row.websiteUrl)});
  }
  return out;
}
