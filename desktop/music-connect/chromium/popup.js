const api=typeof browser!=='undefined'?browser:chrome;
const status=document.getElementById('status');
// Limit the explicit activeTab grant to the known MSS web/preview hosts.
function isMss(url){try{const u=new URL(url);return !u.username&&!u.password&&((u.protocol==='https:'&&!u.port&&(u.hostname==='multisports-scoring.pages.dev'||u.hostname==='multisports-api.fr'||/^dartscounter[a-z0-9-]*\.(?:local-corp\.)?webcontainer\.io$/.test(u.hostname)))||(['http:','https:'].includes(u.protocol)&&['localhost','127.0.0.1'].includes(u.hostname)&&['5173','4173'].includes(u.port)));}catch{return false;}}
document.getElementById('connect').addEventListener('click',async()=>{
  try{const [tab]=await api.tabs.query({active:true,currentWindow:true});if(!tab||!isMss(tab.url))throw new Error('Ouvre MSS dans cet onglet (site officiel ou aperçu DartsCounter).');
    const granted=await api.permissions.contains({origins:['https://www.deezer.com/*','https://deezer.com/*']});
    if(!granted){status.textContent='Autorise l’accès aux sites Deezer dans les réglages de l’extension.';return;}
    await api.scripting.executeScript({target:{tabId:tab.id},files:['mss.js']});status.textContent='Onglet relié. Active Music Connect PC dans le panneau Deezer de MSS. Répète après un rechargement complet.';
  }catch(e){status.textContent=e?.message||'Connexion impossible.';}
});
