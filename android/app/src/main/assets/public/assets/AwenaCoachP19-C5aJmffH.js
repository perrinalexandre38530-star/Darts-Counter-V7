const u=new Map;function $(s,t){return u.set(s,t),()=>{u.get(s)===t&&u.delete(s)}}const d=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9 -]/g," ").replace(/\s+/g," ").trim();function f(s,t){const r=t.route?.replace(/ /g,"_")||"",o=u.get(r);if(!o)return;const i=d(s),e=/^MSS-COACH-DETAIL:p19:([a-z0-9_-]+)$/i.exec(s),a=/^(oui|oui merci|plus de details|details)$/.test(i),m=/^(conseil|un conseil|donne moi un conseil|que viser|quoi viser|ou viser|que dois je viser|quelle cible|que faire|ou en suis je|mon objectif|mon objectif actuel|ma progression|mon score|quel est mon score|quelle est ma situation|situation actuelle|quelle strategie|que me conseilles tu|pourquoi cette cible|pourquoi cette penalite|pourquoi je perds une vie|pourquoi ce bonus|qui sert|a qui de servir)$/.test(i);if(!e&&!a&&!m)return;const n=o();if(n.route!==r||t.sport&&t.sport!==n.sport)return;const c=`${r}-${n.key}`.toLowerCase().replace(/[^a-z0-9_-]/g,"-"),l=`coach-p19:${c}`;if(e&&e[1]!==c||a&&t.extra?.awenaKnowledgeTopic!==l)return;const p=!!e||a;return{knowledgeTopic:l,text:`## ${n.title}
${n.situation}

${n.advice}${p?`

${n.detail}`:`

Veux-tu davantage de détails ?`}`,actions:p?[]:[{id:"coach-p19-detail",kind:"ask",label:"Oui, plus de détails",prompt:`MSS-COACH-DETAIL:p19:${c}`}]}}function g(s,t){const r=s.filter(e=>e.measuredCount>0&&e.average!==null),o=t?`DartSet actuel : ${t.name}. ${r.length} matériel(s) avec une performance mesurée pour cet exercice.`:`${r.length} matériel(s) avec une performance mesurée pour cet exercice.`,i=s.map(e=>`- ${e.name}${(t?.key?e.key===t.key:e.id===t?.id)?" (actuel)":""} : ${e.sessions} séance(s), ${e.measuredCount} mesurée(s), moyenne des 5 dernières au maximum : ${e.average===null?"indisponible":`${e.average}/100`}, record : ${e.best?`${e.best.score}/100`:"indisponible"}.`).join(`
`);return{summary:o,detail:`${i||"Aucune séance antérieure attribuée à un DartSet."}

Les séances sans matériel renseigné sont exclues. Compare à exercice identique et sur plusieurs séances ; ces écarts ne prouvent pas un effet causal du matériel.`}}export{f as a,$ as p,g as s};
