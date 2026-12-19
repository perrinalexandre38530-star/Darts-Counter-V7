let s;function m(e){return s=e,()=>{s===e&&(s=void 0)}}const g=e=>e?"activé":"désactivé",f=e=>({simple:"libre",single:"libre",double:"double obligatoire",master:"double ou triple (Master)"})[e]??e,$=(e,r)=>`${e==="best_of"?"Best of":e==="first_to"?"First to":e} ${r}`;function b(e,r,u){const t=s;if(!t||String(r.route||"").replace(/ /g,"_")!==t.route||r.sport&&r.sport!=="darts")return;const o=e.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[?!.,']/g," ").replace(/\s+/g," ").trim(),a=`MSS-ACTIVE-DETAIL:${t.route}:${t.mode}`,l=`active-darts:${t.route}:${t.mode}`,n=e.toLowerCase()===a.toLowerCase()||r.extra?.awenaKnowledgeTopic===l&&/^(oui|oui merci|details|plus de details|vas y)$/.test(o),c=/^(?:(?:quelles sont|explique moi|donne moi|rappelle moi) )?(?:les )?(?:regles|regles du jeu|regles de ma partie|regles de cette partie|regles actuelles|configuration|ma configuration|mes reglages|mes parametres|parametres|but du jeu|objectif du jeu|principe du jeu)(?: en detail| detaillees)?$/.test(o);if(!n&&!c||r.extra?.awenaModeTopic&&r.mode&&r.mode!==t.mode)return;const i=n||/detail/.test(o),d=i?u(t.mode):void 0;return{modeId:t.mode,knowledgeTopic:l,text:i?`## ${t.title} — RÉGLAGES ACTUELS
${t.lines.map(p=>`- ${p}`).join(`
`)}${d?`

## RÈGLES GÉNÉRALES (les réglages ci-dessus priment)
${d}`:""}`:`## ${t.title}
${t.summary}

Veux-tu connaître les règles en détail ?`,actions:i?[]:[{id:"active-darts-detail",kind:"ask",label:"Oui, toutes les règles",prompt:a}]}}export{b as a,f as e,$ as f,m as p,g as y};
