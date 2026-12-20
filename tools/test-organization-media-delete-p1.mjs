import assert from "node:assert/strict";
import fs from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import vm from "node:vm";

// Execute the actual service with only its external dependencies mocked.
const source = fs.readFileSync(new URL("../src/organizations/organizationService.ts", import.meta.url), "utf8");
const stripped = stripTypeScriptTypes(source, {mode:"transform"}).replace(/^import .*;\s*$/gm,"").replace(/^export /gm,"");
let rpc = async () => ({data:true,error:null});
const storage = new Map();
let teams = [{clubId:"cloud",managed:true},{clubId:"local",managed:true},{id:"personal"}];
let personal = false;
const ctx = vm.createContext({
  console, Date, Math, crypto:globalThis.crypto,
  window:{localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)}},
  getAccountScopeId:()=>"uid",
  supabase:{rpc:(...args)=>rpc(...args)},
  isSupabaseRestCircuitOpen:()=>false,isSupabaseTransientUnavailableError:()=>false,
  loadTeams:()=>teams,saveTeams:next=>{teams=next;},
  removeRevokedOrganizationTeams:(items,revoked)=>items.filter(t=>!(t.managed&&revoked.has(t.clubId))),
  loadOrganizationWorkspace:()=>({kind:"organization",organizationId:"cloud"}),
  enterPersonalWorkspace:()=>{personal=true;},
});
vm.runInContext(stripped.replace(/void import\("\.\.\/lib\/cloudEvents"\)[\s\S]*?\.catch\(\(\) => undefined\);/,"void 0;")+"\nthis.api={deleteOrganization,updateOrganizationProfile,loadOrganizationLocalState,listMyOrganizations};",ctx);
const api=ctx.api;
const key="msc_organizations_v1:uid";
const row=(id,source,role="owner")=>({id,source,role,name:"Club "+id,profile:{logoMediaKey:"club_logo:"+id,logoUrl:"https://old.example/logo.png"}});
const seed=(rows)=>storage.set(key,JSON.stringify({organizations:rows,activeOrganizationId:rows[0]?.id,groups:[],events:[]}));
seed([row("cloud","cloud"),row("local","local"),row("other","cloud","admin")]);
let calls=0;
rpc=async()=>{calls++;return {data:null,error:{message:"FORBIDDEN"}};};
await assert.rejects(api.deleteOrganization("uid","other"),/propriétaire/);
assert.equal(calls,0);
await assert.rejects(api.deleteOrganization("uid","cloud"),/droits/);
assert.equal(api.loadOrganizationLocalState("uid").organizations.length,3);
await assert.rejects(api.updateOrganizationProfile("uid","cloud",{logoUrl:"https://new.example/logo.png"},{requireCloud:true}),/droits/);
assert.equal(api.loadOrganizationLocalState("uid").organizations[0].profile.logoUrl,"https://old.example/logo.png");
const freshKey="club_logo:cloud:1730000000000-abc123";
rpc=async(name,args)=>({data:{...row("cloud","cloud"),profile:{...args.p_profile},logoMediaKey:args.p_logo_media_key},error:null});
await api.updateOrganizationProfile("uid","cloud",{logoMediaKey:freshKey,logoUrl:"https://new.example/logo.png"},{requireCloud:true});
assert.equal(api.loadOrganizationLocalState("uid").organizations[0].profile.logoMediaKey,freshKey);
assert.equal(api.loadOrganizationLocalState("uid").organizations[0].profile.logoUrl,"https://new.example/logo.png");
rpc=async(name)=>{assert.equal(name,"ms_org_delete_organization");return {data:true,error:null};};
await api.deleteOrganization("uid","cloud");
assert.equal(personal,true);
assert.equal(api.loadOrganizationLocalState("uid").organizations.some(o=>o.id==="cloud"),false);
assert.equal(teams.some(t=>t.clubId==="cloud"),false);
rpc=async()=>{throw new Error("local deletion must not contact server");};
await api.deleteOrganization("uid","local");
assert.equal(api.loadOrganizationLocalState("uid").organizations.some(o=>o.id==="local"),false);
assert.equal(teams.some(t=>t.id==="personal"),true);
rpc=async()=>({data:[row("cloud","cloud"),row("other","cloud","admin")],error:null});
assert.equal((await api.listMyOrganizations("uid")).organizations.some(o=>o.id==="cloud"),false);
const sql=fs.readFileSync(new URL("../supabase/migrations/20261220210000_organization_delete_owner.sql",import.meta.url),"utf8");
assert.match(sql,/for update/i);assert.match(sql,/v_owner <> v_me/);assert.match(sql,/ms_org_has_role/);
assert.match(sql,/grant execute .* to authenticated/i);
console.log("PASS: owner-only, failed cloud delete, failed cloud media write, versioned media roundtrip, cloud and local deletion, stale list, personal team preserved, SQL contract");
