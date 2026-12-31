export type X01ReportColorOwner={id?:string;name?:string;color?:string};
/** Archived report detail rows contain display names, not ids. Only use a unique
 * known label in an identity column (or a player-specific section title). */
export function x01DetailColor(owners:readonly X01ReportColorOwner[],columns:readonly string[],row:readonly string[],title:string):string|undefined{
  const ownerColor=(value:string)=>{
    const label=value.trim().replace(/^(?:ÉQ\.|TEAM|J\.|P\.)\s+/i,'');
    const matches=owners.filter(o=>o.name?.trim()===label);
    return matches.length===1?matches[0]?.color:undefined;
  };
  for(let i=0;i<columns.length;i++)if(/^(PARTICIPANT|JOUEUR|PLAYER|CAMP|SIDE|TEAM|ÉQUIPE)$/i.test(columns[i]||'')&&row[i])return ownerColor(row[i]!);
  const marker=title.split(' · ');
  if(marker.length===2&&/^(DOUBLES|DOUBLES VISÉS|AIMED DOUBLES|IMPACTS PAR SECTEUR|SECTOR HITS|SECTOR IMPACTS|HITS BY SEGMENT)$/i.test(marker[0]||''))return ownerColor(marker[1]||'');
  return undefined;
}
