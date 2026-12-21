(()=>{
  if(globalThis.__mssDeezerDesktopBridgeV1)return;
  globalThis.__mssDeezerDesktopBridgeV1=true;
  const api=typeof browser!=='undefined'?browser:chrome;
  let busy=false,last=0;
  window.addEventListener('message',async event=>{
    const m=event.data;
    if((event.source!==window&&event.source!==null)||event.origin!==location.origin||m?.type!=='mss-deezer-request-v1'||typeof m.id!=='string'||!/^[a-z0-9-]{1,80}$/i.test(m.id)||busy||Date.now()-last<750)return;
    busy=true;last=Date.now();
    let result;
    try{result=await api.runtime.sendMessage({type:'mss-deezer-read-v1'});}catch{result={status:'unavailable'};}
    finally{busy=false;}
    window.postMessage({type:'mss-deezer-response-v1',id:m.id,result},location.origin);
  });
})();

// P24 bridge. No metadata leaves the extension until the MSS ON switch requests it.
(()=>{
  if(globalThis.__mssBrowserBridgeV1)return;
  globalThis.__mssBrowserBridgeV1=true;
  const api=typeof browser!=='undefined'?browser:chrome;
  let busy=false,last=0;
  window.addEventListener('message',async event=>{
    const m=event.data;
    if((event.source!==window&&event.source!==null)||event.origin!==location.origin||!['mss-browser-probe-v1','mss-browser-read-v1'].includes(m?.type)||typeof m.id!=='string'||!/^[a-z0-9-]{1,80}$/i.test(m.id)||busy||Date.now()-last<500)return;
    busy=true;last=Date.now();
    try{const result=await api.runtime.sendMessage({type:m.type,previous:m.previous,preferred:m.preferred});window.postMessage({type:'mss-browser-response-v1',id:m.id,result},location.origin);}catch{/* missing/uninstalled extension: app times out */}
    finally{busy=false;}
  });
})();
