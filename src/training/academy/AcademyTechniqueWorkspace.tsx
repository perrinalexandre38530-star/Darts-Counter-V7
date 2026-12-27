import * as React from "react";
import AcademyTechniqueProgram from "./AcademyTechniqueProgram";
import AcademyStanceGuide from "./AcademyStanceGuide";
import AcademyGripGuide from "./AcademyGripGuide";
import AcademyAimGuide from "./AcademyAimGuide";
import AcademyThrowGuide from "./AcademyThrowGuide";
import AcademyFollowGuide from "./AcademyFollowGuide";
import AcademyReleaseGuide from "./AcademyReleaseGuide";
import { TechniqueIcon } from "./AcademyTechniqueIcons";
import "./academyStance.css";
export type TechniqueView = "guide" | "practice" | "history";
export const TECHNIQUE_TABS = [
 {id:"stance",label:"POSTURE",Guide:AcademyStanceGuide},
 {id:"grip",label:"GRIP",Guide:AcademyGripGuide},
 {id:"aim",label:"VISÉE",Guide:AcademyAimGuide},
 {id:"throw",label:"LANCER",Guide:AcademyThrowGuide},
 {id:"release",label:"LÂCHER",Guide:AcademyReleaseGuide},
 {id:"follow",label:"SUIVI",Guide:AcademyFollowGuide},
] as const;
export type TechniqueTab = typeof TECHNIQUE_TABS[number]["id"];
export default function AcademyTechniqueWorkspace({participantId,speak,initialView,onTabChange,initialTab}: {participantId?:string|null;speak:(text:string)=>void;initialView:TechniqueView;onTabChange:()=>void;initialTab?:TechniqueTab}) {
 const [active,setActive]=React.useState<TechniqueTab|"program">(initialTab??(initialView==="guide"?"stance":"program"));
 const [visited,setVisited]=React.useState<readonly TechniqueTab[]>(initialTab&&initialTab!=="stance"?["stance",initialTab]:["stance"]);
 const [overrides,setOverrides]=React.useState<Partial<Record<TechniqueTab,{view:TechniqueView;revision:number}>>>({});
 const prefix=React.useId();
 const refs=React.useRef<(HTMLButtonElement|null)[]>([]);
 function select(id:TechniqueTab|"program"){if(id===active)return;onTabChange();setActive(id);if(id!=="program")setVisited(prev=>prev.includes(id)?prev:[...prev,id]);}
 const ids:readonly (TechniqueTab|"program")[]=[...TECHNIQUE_TABS.map(t=>t.id),"program"];
 function navigate(e:React.KeyboardEvent<HTMLButtonElement>,i:number){let next=i;if(e.key==="ArrowRight")next=(i+1)%ids.length;else if(e.key==="ArrowLeft")next=(i+ids.length-1)%ids.length;else if(e.key==="Home")next=0;else if(e.key==="End")next=ids.length-1;else return;e.preventDefault();select(ids[next]!);refs.current[next]?.focus();}
 return <div className="mssTechniqueWorkspace">
  <nav className="mssTechniqueTabs" role="tablist" aria-label="Techniques de lancer">
   {TECHNIQUE_TABS.map((tab,i)=><button type="button" key={tab.id} ref={el=>{refs.current[i]=el;}} id={`${prefix}-${tab.id}-tab`} role="tab" aria-selected={active===tab.id} aria-controls={`${prefix}-${tab.id}-panel`} tabIndex={active===tab.id?0:-1} onClick={()=>select(tab.id)} onKeyDown={e=>navigate(e,i)}><TechniqueIcon icon={tab.id}/><span>{tab.label}</span></button>)}
   <button type="button" className="mssProgramTab" ref={el=>{refs.current[TECHNIQUE_TABS.length]=el;}} tabIndex={active==="program"?0:-1} onKeyDown={e=>navigate(e,TECHNIQUE_TABS.length)} id={`${prefix}-program-tab`} role="tab" aria-selected={active==="program"} aria-controls={`${prefix}-program-panel`} onClick={()=>select("program")}><TechniqueIcon icon="stats"/><span>BILAN GLOBAL</span></button>
  </nav>
  <div className="mssTechniqueTabPanel" role="tabpanel" id={`${prefix}-program-panel`} aria-labelledby={`${prefix}-program-tab`} hidden={active!=="program"}>{active==="program"&&<AcademyTechniqueProgram participantId={participantId} speak={speak} open={(id,view)=>{setOverrides(prev=>({...prev,[id]:{view,revision:(prev[id]?.revision??0)+1}}));select(id);}}/>}</div>
  {TECHNIQUE_TABS.map(({id,Guide})=><div key={id} role="tabpanel" id={`${prefix}-${id}-panel`} aria-labelledby={`${prefix}-${id}-tab`} className="mssTechniqueTabPanel" hidden={id!==active}>{visited.includes(id)&&<Guide key={`${participantId || "guest"}:${overrides[id]?.revision??0}`} participantId={participantId} speak={speak} initialView={overrides[id]?.view??initialView}/>}</div>)}
 </div>;
}
