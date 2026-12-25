// Session-local control; never changes the saved match configuration.
let snapshot: {available:boolean; enabled:boolean} = {available:false,enabled:false};
const listeners = new Set<()=>void>();
export const getStadiumControl = () => snapshot;
export function subscribeStadiumControl(fn:()=>void) {listeners.add(fn);return ()=>{listeners.delete(fn);};}
function publish(available:boolean,enabled:boolean) {snapshot={available,enabled};listeners.forEach(fn=>fn());}
export function mountStadiumControl(available:boolean) {publish(available,available);return ()=>publish(false,false);}
export function toggleStadiumControl() {if(snapshot.available)publish(true,!snapshot.enabled);}
