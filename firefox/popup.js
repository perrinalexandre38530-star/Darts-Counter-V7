const api=typeof browser!=='undefined'?browser:chrome;
const status=document.getElementById('status');
function isMss(url){try{const u=new URL(url);return !u.username&&!u.password&&((u.protocol==='https:'&&!u.port&&(u.hostname==='multisports-scoring.pages.dev'||u.hostname==='multisports-api.fr'||/^dartscounter[a-z0-9-]*\.(?:local-corp\.)?webcontainer\.io$/.test(u.hostname)))||(['http:','https:'].includes(u.protocol)&&['localhost','127.0.0.1'].includes(u.hostname)&&['5173','4173'].includes(u.port)));}catch{return false;}}
const button=document.getElementById('connect');
let currentTab;button.disabled=true;
api.tabs.query({active:true,currentWindow:true}).then(tabs=>{currentTab=tabs[0];button.disabled=false;},()=>{status.textContent='Onglet indisponible.';});
button.addEventListener('click',async()=>{
  try{
    const tab=currentTab;if(!tab||!isMss(tab.url))throw new Error('Ouvre MSS ou son aperçu StackBlitz dans un onglet séparé.');
    const u=new URL(tab.url),official=['multisports-scoring.pages.dev','multisports-api.fr'].includes(u.hostname);
    if(!official){
      const match=`${u.protocol}//${u.hostname}/*`;
      if(!await api.permissions.request({origins:[match]}))throw new Error('Autorisation refusée.');
      const id='mss-dev-'+u.hostname.replace(/[^a-z0-9-]/g,'-')+'-'+u.protocol.slice(0,-1);
      const existing=await api.scripting.getRegisteredContentScripts({ids:[id]});
      if(!existing.length)await api.scripting.registerContentScripts([{id,matches:[match],js:['mss.js'],allFrames:true,persistAcrossSessions:true,runAt:'document_idle'}]);
    }
    await api.scripting.executeScript({target:{tabId:tab.id},files:['mss.js']});
    const check=await api.scripting.executeScript({target:{tabId:tab.id},func:async()=>{
      const ext=typeof browser!=='undefined'?browser:chrome;
      try{const result=await ext.runtime.sendMessage({type:'mss-browser-probe-v1'});return result?.protocol===1;}catch{return false;}
    }});
    if(check?.[0]?.result!==true)throw new Error('Pont MSS non confirmé. Recharge cet onglet puis réessaie.');
    status.textContent='✓ Liaison vérifiée. Retourne dans MSS et active Détection automatique (ON).';
  }catch(e){status.textContent=e?.message||'Connexion impossible.';}
});
