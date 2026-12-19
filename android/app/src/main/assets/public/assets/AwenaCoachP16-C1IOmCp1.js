let t;function r(o){return t=o,()=>{t===o&&(t=void 0)}}function l(o,i){const e=t;if(!e||i.route?.replace(/ /g,"_")!==e.route||i.sport&&i.sport!=="darts")return;const a=o.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9 -]/g," ").replace(/\s+/g," ").trim(),u=`coach-p16:${e.route}:${e.mode}`,s=a===`mss-coach-detail ${e.mode}`||i.extra?.awenaKnowledgeTopic===u&&/^(oui|oui merci|plus de details|details)$/.test(a);if(!(!s&&!/^(quel est mon score|mon score|quelle est ma situation|situation actuelle|mon objectif actuel|quelle strategie|que me conseilles tu|comment gagner ma partie|que viser|quoi viser|ou viser|que dois je viser|quelle cible|conseil|un conseil|donne moi un conseil|que faire|ou en suis je|mon objectif|ma progression|pourquoi cette cible)$/.test(a)))return{modeId:e.mode,knowledgeTopic:u,text:`## ${e.title}
${e.situation}

${e.advice}${s?`

${e.detail}`:`

Veux-tu davantage de détails ?`}`,actions:s?[]:[{id:"coach-p16-detail",kind:"ask",label:"Oui, plus de détails",prompt:`MSS-COACH-DETAIL:${e.mode}`}]}}export{l as a,r as p};
