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
  // Read and probe have separate slots. A stuck read cannot prevent a metadata-free probe.
  const slots={probe:{busy:false,last:-Infinity},read:{busy:false,last:-Infinity}};
  const timeout=Symbol('mss-runtime-timeout');
  async function boundedRequest(message){
    let timer;
    try{return await Promise.race([api.runtime.sendMessage(message),new Promise(resolve=>{timer=setTimeout(()=>resolve(timeout),3500);})]);}
    finally{clearTimeout(timer);}
  }
  window.addEventListener('message',async event=>{
    const m=event.data;
    if((event.source!==window&&event.source!==null)||event.origin!==location.origin||!['mss-browser-probe-v1','mss-browser-read-v1'].includes(m?.type)||typeof m.id!=='string'||!/^[a-z0-9-]{1,80}$/i.test(m.id))return;
    const probe=m.type==='mss-browser-probe-v1',slot=slots[probe?'probe':'read'];
    if(slot.busy||Date.now()-slot.last<500)return;
    slot.busy=true;slot.last=Date.now();
    try{
      const result=await boundedRequest(probe?{type:m.type}:{type:m.type,previous:m.previous,preferred:m.preferred});
      // No speculative probe response: a missing service worker remains detectable.
      if(result===timeout&&probe)return;
      window.postMessage({type:'mss-browser-response-v1',id:m.id,result:result===timeout?{enabled:true,permission:true,diagnostic:'timeout',sources:[]}:result},location.origin);
    }catch{/* missing/uninstalled extension: app times out */}
    finally{slot.busy=false;}
  });
})();
