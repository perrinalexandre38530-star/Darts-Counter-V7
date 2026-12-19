import * as React from "react";
import AcademyStanceGuide from "./AcademyStanceGuide";
import AcademyGripGuide from "./AcademyGripGuide";
import AcademyAimGuide from "./AcademyAimGuide";
import AcademyThrowGuide from "./AcademyThrowGuide";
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
] as const;
export type TechniqueTab = typeof TECHNIQUE_TABS[number]["id"];
export default function AcademyTechniqueWorkspace({participantId,speak,initialView,onTabChange}: {participantId?:string|null;speak:(text:string)=>void;initialView:TechniqueView;onTabChange:()=>void}) {
 const [active,setActive]=React.useState<TechniqueTab>("stance");
 const [visited,setVisited]=React.useState<readonly TechniqueTab[]>(["stance"]);
 const prefix=React.useId();
 const refs=React.useRef<(HTMLButtonElement|null)[]>([]);
 function select(id:TechniqueTab){if(id===active)return;onTabChange();setActive(id);setVisited(prev=>prev.includes(id)?prev:[...prev,id]);}
 return <div className="mssTechniqueWorkspace">
  <nav className="mssTechniqueTabs" role="tablist" aria-label="Techniques de lancer">
   {TECHNIQUE_TABS.map((tab,i)=><button type="button" key={tab.id} ref={el=>{refs.current[i]=el;}} id={`${prefix}-${tab.id}-tab`} role="tab" aria-selected={active===tab.id} aria-controls={`${prefix}-${tab.id}-panel`} tabIndex={active===tab.id?0:-1} onClick={()=>select(tab.id)} onKeyDown={e=>{let next=i;if(e.key==="ArrowRight")next=(i+1)%TECHNIQUE_TABS.length;else if(e.key==="ArrowLeft")next=(i+TECHNIQUE_TABS.length-1)%TECHNIQUE_TABS.length;else if(e.key==="Home")next=0;else if(e.key==="End")next=TECHNIQUE_TABS.length-1;else return;e.preventDefault();select(TECHNIQUE_TABS[next]!.id);refs.current[next]?.focus();}}><TechniqueIcon icon={tab.id}/><span>{tab.label}</span></button>)}
  </nav>
  {TECHNIQUE_TABS.map(({id,Guide})=><div key={id} role="tabpanel" id={`${prefix}-${id}-panel`} aria-labelledby={`${prefix}-${id}-tab`} className="mssTechniqueTabPanel" hidden={id!==active}>{visited.includes(id)&&<Guide key={participantId || "guest"} participantId={participantId} speak={speak} initialView={initialView}/>}</div>)}
 </div>;
}
