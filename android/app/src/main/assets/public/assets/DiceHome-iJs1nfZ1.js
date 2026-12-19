import{r as c,j as e}from"./index-J6u77tsg.js";import{o as u,u as x}from"./App-Cbie6kdq.js";import{A as y}from"./ActiveProfileCard-CKdYWv7O.js";import{A as b}from"./ArcadeTicker-dj9FFSom.js";import{P as w}from"./AdSlot-Cts3uxlP.js";import{S as v}from"./SportHomeWelcomeHeader-BNZ82to_.js";import"./challengeCloudflareApi-Bo8xNOMl.js";import"./logo-foot-DPPYxvWC.js";import"./tvNativeAppBridge-B63FzdY0.js";import"./storageVault-BZ_oROT5.js";import"./organizationWorkspace-B5U-KbNj.js";import"./canonicalAccountProfile-C2y7UGLr.js";import"./ProfileAvatar-DEuym1y9.js";import"./ProfileStarRing-CJSPfMQ_.js";import"./x01CanonicalProjection-BThvRzMX.js";import"./x01CanonicalIndexStoreV2-Cg6vpnhO.js";import"./x01StatsContext-BgpJ7wBH.js";import"./statsNormalized-BOi7IXfI.js";import"./SportWelcomeWatermark-DvQ8uk_a.js";import"./SeasonalDoodle-DIbNEAkK.js";import"./seasonalDecorationPreference-Cdi4sDjd.js";const j=620,S=10,l={width:"100%",maxWidth:j,paddingInline:S};function N(o){const i=o,t=i?.profiles??[],r=i?.activeProfileId??null;return t.length?r?t.find(s=>s.id===r)??t[0]:t[0]:null}function C(o=[]){const i=c.useRef(null),t=c.useRef(null),[r,s]=c.useState(1);return c.useLayoutEffect(()=>{const a=()=>{const p=i.current,m=t.current;if(!p||!m)return;m.style.transform="scale(1)",m.offsetHeight;const d=p.getBoundingClientRect().width,f=m.getBoundingClientRect().width;if(!d||!f)return;const g=f>d?Math.max(.75,Math.min(1,d/f)):1;s(g)};a();const n=()=>a();return window.addEventListener("resize",n),()=>window.removeEventListener("resize",n)},o),{wrapRef:i,textRef:t,scale:r}}const R=o=>`data:image/svg+xml;charset=UTF-8,${encodeURIComponent(o)}`,h=R(`
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="350" viewBox="0 0 1200 350">
  <defs>
    <radialGradient id="bg" cx="50%" cy="35%" r="80%">
      <stop offset="0%" stop-color="#1b1630"/>
      <stop offset="55%" stop-color="#0b0f18"/>
      <stop offset="100%" stop-color="#050710"/>
    </radialGradient>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#8b5cf6"/>
      <stop offset="0.5" stop-color="#ffffff"/>
      <stop offset="1" stop-color="#8b5cf6"/>
    </linearGradient>
    <filter id="glow" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="10" result="b"/>
      <feColorMatrix in="b" type="matrix" values="0 0 0 0 0.55  0 0 0 0 0.35  0 0 0 0 1  0 0 0 0.9 0" result="g"/>
      <feMerge><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>
  <rect width="1200" height="350" fill="url(#bg)"/>
  <g opacity="0.18" filter="url(#glow)">
    <circle cx="240" cy="175" r="140" fill="#8b5cf6"/>
    <circle cx="980" cy="175" r="180" fill="#8b5cf6"/>
  </g>
  <g transform="translate(620 78)">
    <rect x="0" y="0" width="500" height="200" rx="26" fill="rgba(0,0,0,0.40)" stroke="rgba(255,255,255,0.14)"/>
    <text x="250" y="92" text-anchor="middle" font-family="Arial" font-size="56" font-weight="900" fill="url(#g)" filter="url(#glow)">DICE</text>
    <text x="250" y="138" text-anchor="middle" font-family="Arial" font-size="22" font-weight="800" fill="rgba(255,255,255,0.86)">SCORING</text>
  </g>
  <g transform="translate(160 85)">
    <rect x="0" y="0" width="180" height="180" rx="30" fill="rgba(255,255,255,0.10)" stroke="rgba(255,255,255,0.14)"/>
    <circle cx="55" cy="55" r="12" fill="rgba(255,255,255,0.55)"/>
    <circle cx="125" cy="55" r="12" fill="rgba(255,255,255,0.55)"/>
    <circle cx="55" cy="125" r="12" fill="rgba(255,255,255,0.55)"/>
    <circle cx="125" cy="125" r="12" fill="rgba(255,255,255,0.55)"/>
    <circle cx="90" cy="90" r="12" fill="rgba(255,255,255,0.55)"/>
  </g>
</svg>
`);function q({store:o,update:i,go:t}){const{theme:r}=u(),{t:s}=x(),a=c.useMemo(()=>N(o),[o]);C([s,r]);const n=c.useMemo(()=>[{id:"dice_duel",title:"Dice Duel",subtitle:"2 joueurs • Score = somme",img:h,onClick:()=>t("dice_menu")},{id:"dice_stats",title:"Stats",subtitle:"(à venir) Historique & classements",img:h,onClick:()=>t("dice_menu")}],[t]);return e.jsx("div",{className:"msc-home-page msc-sport-home-page dice-home",style:{minHeight:"100vh",paddingTop:18,paddingBottom:96,background:r.bg,color:r.text,display:"flex",flexDirection:"column",alignItems:"center",gap:14},children:e.jsxs("div",{className:"msc-landscape-page-shell msc-home-layout msc-sport-home-layout",children:[e.jsx("div",{className:"msc-landscape-header msc-sport-home-header",children:e.jsx("div",{className:"msc-sport-home-header-inner",style:{...l,boxSizing:"border-box"},children:e.jsx(v,{sport:"dicegame",title:"DICE SCORING",welcome:s?.("home.welcome","Bienvenue"),accent:r.primary??"#8b5cf6",borderSoft:r.borderSoft??"rgba(255,255,255,0.10)"})})}),e.jsxs("section",{className:"msc-landscape-primary msc-home-primary msc-sport-home-primary",children:[e.jsx("div",{className:"msc-home-ad msc-home-ad--top",style:{...l,marginBottom:0},children:e.jsx(w,{placement:"home",slotKey:"page-home-dice-under-header"})}),e.jsx("div",{className:"msc-home-profile-slot msc-sport-home-profile",style:l,children:e.jsx(y,{theme:r,profile:a,onEdit:()=>t("profiles",{view:"me"}),onPick:()=>t("profiles",{view:"locals"})})})]}),e.jsxs("aside",{className:"msc-landscape-secondary msc-home-secondary msc-sport-home-secondary",children:[e.jsx("div",{className:"msc-sport-home-right-card",style:l,children:e.jsx(b,{items:n,theme:r})}),e.jsx("div",{className:"msc-sport-home-actions",style:l,children:e.jsx("button",{onClick:()=>t("games"),style:{width:"100%",borderRadius:16,padding:"14px 14px",border:`1px solid ${r.borderSoft??"rgba(255,255,255,0.18)"}`,background:"rgba(255,255,255,0.08)",color:r.text,fontWeight:1e3,letterSpacing:.8,textTransform:"uppercase",cursor:"pointer"},children:"Aller aux jeux"})})]})]})})}export{q as default};
