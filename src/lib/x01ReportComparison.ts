import type {ChallengeExportReport,ChallengeExportSection} from './challengeResultsExport';
import type {X01ConfigV3} from '../types/x01v3';
/** A raw target without its documented victory mode is not a BO/FT format. */
export function x01ReportFormat(c:X01ConfigV3,unit:'legs'|'sets'):string {
  const format=unit==='legs'?c.legFormat:c.setFormat;
  const legacy=c.matchFormat?.unit===unit?c.matchFormat:undefined;
  const mode=format?.type??(unit==='legs'?c.legVictoryMode:c.setVictoryMode)??legacy?.type;
  const target=format?.target??(unit==='legs'?c.legVictoryTarget:c.setVictoryTarget)??legacy?.target;
  if(!mode||!Number.isInteger(target)||Number(target)<1)return '—';
  return (/first/i.test(mode)?'FT':'BO')+target;
}

/** Pivot saved per-person tables on unique labels only. Duplicate display names
 * remain separate in the original evidence rather than accidentally merging. */
export function compareX01ReportSections(report:ChallengeExportReport):ChallengeExportSection[]{
  const source=report.details||[];
  const result:ChallengeExportSection[]=[];
  const owners=report.participantColors?.length?report.participantColors:report.players;
  const clean=(n:string)=>n.replace(/^(?:ÉQ\.|J\.|TEAM|P\.)\s+/i,'').trim();
  const identity=(n:string)=>{const a=owners.filter(o=>clean(o.name||'')===clean(n));return a.length===1?a[0]:undefined;};
  const consumed=new Set<ChallengeExportSection>();
  for(const section of source){
    if(consumed.has(section))continue;
    if(section.comparison) {result.push(section);continue;}
    const match=section.title.match(/^(DOUBLES VISÉS|DOUBLES|IMPACTS PAR SECTEUR|AIMED DOUBLES|HITS BY SECTOR) · (.+)$/);
    if(match){
      const peers=source.filter(s=>s.title.startsWith(match[1]+' · '));
      const labels=peers.map(s=>s.title.slice(match[1].length+3));
      if(labels.some(n=>!identity(n))||new Set(labels.map(clean)).size!==labels.length){
        result.push(section);continue;
      }
      peers.forEach(s=>consumed.add(s));
      for(let offset=0;offset<labels.length;offset+=4){
        const group=peers.slice(offset,offset+4), names=labels.slice(offset,offset+4);
        const keys=[...new Set(group.flatMap(s=>s.rows.map(r=>r[0])))];
        const rows=keys.flatMap(key=>section.columns.slice(1).map((metric,j)=>[key+' · '+metric,...group.map(s=>s.rows.find(r=>r[0]===key)?.[j+1]??'—')]));
        result.push({title:match[1],columns:[section.columns[0],...names],rows,note:section.note,comparison:true,columnColors:names.map(n=>identity(n)?.color||'')});
      }
      continue;
    }
    const at=section.columns.findIndex(c=>/^(PARTICIPANT|CAMP|JOUEUR|PLAYER|SIDE)$/.test(c));
    // Unique per-person metrics only. Never pivot event logs or duplicate rows.
    if(at===0&&section.rows.length>1&&section.rows.every(r=>!!identity(r[0]))&&new Set(section.rows.map(r=>clean(r[0]))).size===section.rows.length){
      for(let offset=0;offset<section.rows.length;offset+=4){
        const group=section.rows.slice(offset,offset+4);
        result.push({...section,columns:['STATISTIQUE',...group.map(r=>r[0])],rows:section.columns.slice(1).map((col,i)=>[col,...group.map(r=>r[i+1])]),comparison:true,columnColors:group.map(r=>identity(r[0])?.color||'')});
      }
    }else result.push(section);
  }
  return result;
}
