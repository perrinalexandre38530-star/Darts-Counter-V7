import { Readable } from 'node:stream';
import { BANDCAMP_RELAY_PATH, handleBandcampRelay } from '../shared/bandcampRelay.mjs';
export function bandcampDevRelay() {
  const middleware = async (req,res,next) => {
    if (req.url?.split('?')[0] !== BANDCAMP_RELAY_PATH) return next();
    try {
      const host=req.headers.host;
      if(!host) throw new Error('host');
      // In StackBlitz the visible origin can be HTTPS even though Vite receives HTTP.
      // Trust only the actual host, never an arbitrary Origin hostname.
      const origin=typeof req.headers.origin==='string'?new URL(req.headers.origin):null;
      const scheme=origin?.host===host&&origin.protocol==='https:'?'https:':'http:';
      const headers=new Headers();
      for(const key of ['origin','sec-fetch-site','content-type']) if(typeof req.headers[key]==='string') headers.set(key,req.headers[key]);
      const method=req.method||'GET';
      const request=new Request(`${scheme}//${host}${req.url}`,{method,headers,...(method==='GET'||method==='HEAD'?{}:{body:Readable.toWeb(req),duplex:'half'})});
      const response=await handleBandcampRelay(request);
      res.statusCode=response.status;response.headers.forEach((v,k)=>res.setHeader(k,v));res.end(await response.text());
    } catch {res.statusCode=502;res.setHeader('content-type','application/json');res.setHeader('cache-control','no-store');res.end(JSON.stringify({error:'dev_relay_unavailable'}));}
  };
  return {name:'mss-bandcamp-readonly-relay',configureServer(server){server.middlewares.use(middleware);},configurePreviewServer(server){server.middlewares.use(middleware);}};
}
