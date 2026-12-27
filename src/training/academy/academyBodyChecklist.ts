/** Device-local preparation checklist; independent from exercise scores and progression. */
export const BODY_CHECKLIST_ITEMS = [
  ["warmup", "Échauffement"],
  ["stance", "Posture"],
  ["breaks", "Pauses"],
  ["water", "Eau"],
] as const;
export type BodyChecklistItem = typeof BODY_CHECKLIST_ITEMS[number][0];
export type BodyChecklist = Record<BodyChecklistItem, boolean>;
type RecordV1 = { current: string; sessions: Record<string, BodyChecklist> };
export const BODY_CHECKLIST_EVENT = "mss:academy-body-checklist";
const blank = (): BodyChecklist => ({warmup:false,stance:false,breaks:false,water:false});
const keyFor = (participantId?:string|null) => "mss-academy-body-v1:" + (participantId==null?"guest":"profile:"+encodeURIComponent(participantId));
const memory = new Map<string, RecordV1>();
const empty = ():RecordV1 => ({current:"preparation",sessions:Object.create(null)});
function load(participantId?:string|null):RecordV1 {
  const key=keyFor(participantId);
  if(memory.has(key)) return memory.get(key)!;
  try {
    const raw=JSON.parse(localStorage.getItem(key)||"null");
    if(!raw||typeof raw.current!=="string"||!raw.sessions||typeof raw.sessions!=="object") return empty();
    const sessions: Record<string,BodyChecklist> = Object.create(null);
    for(const [id,value] of Object.entries(raw.sessions).slice(-24)){
      if(!value||typeof value!=="object")continue;
      const row=blank();
      for(const [item] of BODY_CHECKLIST_ITEMS)row[item]=(value as Partial<BodyChecklist>)[item]===true;
      sessions[id]=row;
    }
    return {current:raw.current,sessions};
  }catch{return empty();}
}
function persist(participantId:string|null|undefined, value:RecordV1):boolean {
  const key=keyFor(participantId);
  let ok=true;
  try {localStorage.setItem(key,JSON.stringify(value));memory.delete(key);}
  catch{memory.set(key,value);ok=false;}
  if(typeof window!=="undefined")window.dispatchEvent(new CustomEvent(BODY_CHECKLIST_EVENT,{detail:key}));
  return ok;
}
export function readBodyChecklist(participantId?:string|null, sessionId?:string):BodyChecklist {
  const value=load(participantId);
  return {...blank(),...(value.sessions[sessionId??value.current]||{})};
}
export function beginBodyChecklist(participantId?:string|null,sessionId?:string):string {
  const id=sessionId??(typeof crypto!=="undefined"&&typeof crypto.randomUUID==="function"?crypto.randomUUID():Date.now()+"-"+Math.random().toString(36).slice(2));
  const value=load(participantId);
  // A resumed workshop keeps its checklist. A genuinely new ID starts empty.
  const sessions=Object.fromEntries([...Object.entries(value.sessions).filter(([k])=>k!==id),[id,value.sessions[id]??blank()]].slice(-24));
  persist(participantId,{current:id,sessions});
  return id;
}
export function setBodyChecklistItem(participantId:string|null|undefined,item:BodyChecklistItem,checked:boolean,sessionId?:string):boolean {
  const value=load(participantId),id=sessionId??value.current;
  const row={...readBodyChecklist(participantId,id),[item]:checked};
  const sessions=Object.fromEntries([...Object.entries(value.sessions).filter(([k])=>k!==id),[id,row]].slice(-24));
  return persist(participantId,{current:id,sessions});
}
