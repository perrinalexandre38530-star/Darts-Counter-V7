import{R as x,j as t}from"./index-J6u77tsg.js";import{P as b}from"./AdSlot-Cts3uxlP.js";import{o as h,u as g,B as v}from"./App-Cbie6kdq.js";import{P as S}from"./ProfileAvatar-DEuym1y9.js";import{P as j}from"./ProfileStarRing-CJSPfMQ_.js";import{bD as w}from"./logo-foot-DPPYxvWC.js";import{n as A,c as k}from"./babyfootStatsAggregate-DI1NK5gR.js";import{b as C}from"./babyFootLevelStarring-Co0l0gWI.js";import"./challengeCloudflareApi-Bo8xNOMl.js";import"./tvNativeAppBridge-B63FzdY0.js";import"./storageVault-BZ_oROT5.js";import"./organizationWorkspace-B5U-KbNj.js";import"./canonicalAccountProfile-C2y7UGLr.js";import"./x01CanonicalProjection-BThvRzMX.js";import"./x01CanonicalIndexStoreV2-Cg6vpnhO.js";import"./x01StatsContext-BgpJ7wBH.js";import"./statsNormalized-BOi7IXfI.js";import"./babyfootPlayerStats-BA3_sI91.js";function q({store:s,go:a}){const{theme:e}=h(),{t:i}=g(),r=s?.profiles??[],n=s?.activeProfileId??null,o=r.find(d=>d.id===n)??r[0]??null,m=o?(i?.("statsShell.players.titleActivePrefix","STATS ")??"STATS ")+o.name:i?.("statsShell.players.titleDefault","STATS JOUEURS")??"STATS JOUEURS",f=x.useMemo(()=>{const d=Array.isArray(s?.history)?s.history:[],u=A(d,{mode:"all",period:"ARV"}),y=k(u,r,String(o?.id||""));return C(y)},[s,r,o?.id]),[c,l]=x.useState(null);return t.jsxs("div",{className:"stats-shell-page container",style:{minHeight:"100vh",display:"flex",flexDirection:"column",paddingTop:16,paddingBottom:0,alignItems:"center",background:e.bg,color:e.text},children:[t.jsx("style",{children:`
        .stats-shell-page {
          --title-min: 26px;
          --title-ideal: 8vw;
          --title-max: 40px;
          --card-pad: 14px;
          --menu-gap: 10px;
          --menu-title: 14px;
          --menu-sub: 12px;
        }
        @media (max-height: 680px), (max-width: 360px) {
          .stats-shell-page {
            --title-min: 24px;
            --title-ideal: 7vw;
            --title-max: 34px;
            --card-pad: 12px;
            --menu-gap: 8px;
            --menu-title: 13.5px;
            --menu-sub: 11px;
          }
        }

        .stats-shell-card { position: relative; }
        .stats-shell-card::before {
          content: "";
          position: absolute;
          inset: -2px;
          border-radius: 18px;
          background:
            radial-gradient(circle at 15% 0%, rgba(255,255,255,.10), transparent 60%);
          opacity: 0.0;
          pointer-events: none;
          animation: statsCardGlow 3.6s ease-in-out infinite;
          mix-blend-mode: screen;
        }
        @keyframes statsCardGlow {
          0%, 100% { opacity: 0.02; }
          50% { opacity: 0.12; }
        }

        .stats-shell-info-btn {
          width: 30px;
          height: 30px;
          border-radius: 999px;
          border: 1px solid ${e.primary}88;
          background: radial-gradient(
            circle at 30% 30%,
            ${e.primary}33,
            rgba(0,0,0,0.85)
          );
          color: #fff;
          display: grid;
          place-items: center;
          font-size: 17px;
          font-weight: 700;
          box-shadow:
            0 0 0 1px ${e.primary}33,
            0 0 10px ${e.primary}55;
          cursor: pointer;
          flex-shrink: 0;
          transition:
            transform .15s ease,
            box-shadow .15s ease,
            background .15s ease,
            opacity .15s ease;
          opacity: 0.9;
          position: relative;
          overflow: hidden;
        }
        .stats-shell-info-btn::before {
          content: "";
          position: absolute;
          inset: -40%;
          background: radial-gradient(
            circle,
            ${e.primary}66,
            transparent 65%
          );
          opacity: 0.0;
          transform: scale(0.8);
          animation: statsInfoGlow 2.6s ease-in-out infinite;
          pointer-events: none;
          mix-blend-mode: screen;
        }
        .stats-shell-info-btn:hover {
          transform: translateY(-1px) scale(1.03);
          box-shadow:
            0 0 0 1px ${e.primary}77,
            0 0 16px ${e.primary}88;
          opacity: 1;
        }
        .stats-shell-info-btn:active {
          transform: translateY(0) scale(0.98);
          box-shadow:
            0 0 0 1px ${e.primary}aa,
            0 0 8px ${e.primary}aa;
        }
        @keyframes statsInfoGlow {
          0%, 100% { opacity: 0.06; transform: scale(0.9); }
          50% { opacity: 0.25; transform: scale(1.05); }
        }
      `}),t.jsxs("div",{style:{width:"100%",maxWidth:"none",paddingInline:0,marginBottom:16},children:[t.jsxs("div",{style:{position:"relative",width:"100%",minWidth:0},children:[t.jsx("img",{src:w,alt:"Statistics Center",draggable:!1,style:{width:"100%",maxWidth:"none",height:"auto",display:"block",filter:`drop-shadow(0 0 14px ${e.primary}55)`}}),t.jsx("div",{style:{position:"absolute",left:6,top:"50%",transform:"translateY(-50%)",zIndex:5},children:t.jsx(v,{onClick:()=>a("babyfoot_menu")})})]}),t.jsx(b,{placement:"stats",slotKey:"page-stats-babyfoot-under-header",style:{marginTop:10,marginBottom:10,paddingInline:8}}),t.jsxs("div",{style:{marginTop:8,display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,paddingInline:8},children:[t.jsx("div",{style:{fontSize:13,lineHeight:1.35,color:e.textSoft,maxWidth:320},children:"Analyse tes performances, les classements, les équipes et les duels (local)."}),t.jsx("button",{onClick:()=>a("sync_center"),style:{borderRadius:999,border:`1px solid ${e.primary}`,padding:"6px 12px",fontSize:11,fontWeight:700,letterSpacing:.5,textTransform:"uppercase",background:e.card,color:e.primary,boxShadow:`0 0 12px ${e.primary}55`,cursor:"pointer",whiteSpace:"nowrap",flexShrink:0},children:i?.("statsShell.syncButton","Sync & partage")??"Sync & partage"})]})]}),t.jsxs("div",{className:"stats-shell-list",style:{width:"100%",maxWidth:"none",display:"flex",flexDirection:"column",gap:"var(--menu-gap)",paddingInline:12},children:[t.jsx(I,{profile:o,label:m,theme:e,levelScore:f,onClick:()=>a("babyfoot_stats_center",{scope:"active"}),onInfo:()=>l("players")}),t.jsx(p,{title:"PROFILS LOCAUX",subtitle:"Centre de stats multi-profils (mêmes onglets Match/Fun/Training/Défis).",theme:e,onClick:()=>a("babyfoot_stats_center",{scope:"locals"}),onInfo:()=>l("locals")}),t.jsx(p,{title:"CLASSEMENTS",subtitle:"Carte classement façon DartsCounter : points, ratio BP/BC, Win%, diff. et séries.",theme:e,onClick:()=>a("babyfoot_stats_center",{scope:"rankings",tab:"classements",onlyRankings:!0}),onInfo:()=>l("rankings")}),t.jsx(p,{title:"ÉQUIPES",subtitle:"Stats détaillées par équipe, teams par défaut et joueurs ayant participé.",theme:e,onClick:()=>a("babyfoot_stats_teams"),onInfo:()=>l("teams")}),t.jsx(p,{title:"HISTORIQUE",subtitle:"Toutes tes parties baby-foot terminées (filtres période/mode).",theme:e,onClick:()=>a("babyfoot_stats_history",{section:"history"}),onInfo:()=>l("history")}),t.jsx(p,{title:i?.("statsShell.sync.title","SYNC & PARTAGE")??"SYNC & PARTAGE",subtitle:i?.("statsShell.sync.subtitle","Export / import de stats, sync entre appareils et via le cloud.")??"Export / import de stats, sync entre appareils et via le cloud.",theme:e,onClick:()=>a("sync_center"),onInfo:()=>l("sync")})]}),t.jsx("div",{style:{height:80}}),c&&t.jsx(P,{mode:c,theme:e,onClose:()=>l(null)})]})}function I({profile:s,label:a,theme:e,onClick:i,onInfo:r,levelScore:n=0}){return t.jsxs("div",{className:"stats-shell-card",style:{position:"relative",borderRadius:16,background:e.card,border:`1px solid ${e.borderSoft}`,boxShadow:`0 16px 32px rgba(0,0,0,.55), 0 0 18px ${e.primary}22`,overflow:"hidden"},children:[t.jsx("button",{onClick:i,style:{width:"100%",display:"flex",alignItems:"center",justifyContent:"space-between",padding:"var(--card-pad)",paddingRight:54,background:"transparent",border:"none",cursor:"pointer"},children:t.jsxs("div",{style:{display:"flex",alignItems:"center",gap:10},children:[t.jsx(T,{profile:s,theme:e,levelScore:n}),t.jsx("div",{style:{fontSize:"var(--menu-title)",fontWeight:900,letterSpacing:.6,textTransform:"uppercase",color:e.primary,textShadow:`0 0 10px ${e.primary}55`,whiteSpace:"normal",overflow:"hidden",textAlign:"left"},children:a})]})}),t.jsx("button",{type:"button",className:"stats-shell-info-btn",onClick:o=>{o.stopPropagation(),r?.()},"aria-label":"Informations",style:{position:"absolute",right:10,top:"50%",transform:"translateY(-50%)"},children:"i"})]})}function T({profile:s,theme:a,levelScore:e=0}){const o=Math.max(0,Math.min(180,Number(e||0)||0));return t.jsxs("div",{style:{position:"relative",width:44,height:44,flexShrink:0,overflow:"visible"},children:[o>0?t.jsx("div",{"aria-hidden":!0,style:{position:"absolute",left:-11,top:-11,width:44+(6+10/2)*2,height:44+(6+10/2)*2,pointerEvents:"none",overflow:"visible"},children:t.jsx(j,{anchorSize:44,gapPx:-2,starSize:10,stepDeg:10,rotationDeg:0,avg3d:o,animateGlow:!0})}):null,t.jsxs("div",{style:{position:"absolute",inset:0,borderRadius:"50%",border:`2px solid ${a.primary}88`,boxShadow:`0 0 14px ${a.primary}55`,overflow:"hidden",background:"#000"},children:[s&&s.avatarDataUrl?t.jsx("img",{src:s.avatarDataUrl,alt:s.name,style:{width:"100%",height:"100%",objectFit:"cover"},draggable:!1}):t.jsx(S,{size:44,dataUrl:void 0,label:s?.name?.[0]?.toUpperCase?.()||"?",showStars:!1}),t.jsx("div",{style:{position:"absolute",inset:0,borderRadius:"50%",boxShadow:`inset 0 0 0 2px ${a.primary}40`,pointerEvents:"none"}})]})]})}function p({title:s,subtitle:a,theme:e,onClick:i,onInfo:r}){return t.jsxs("div",{className:"stats-shell-card",style:{position:"relative",borderRadius:16,background:e.card,border:`1px solid ${e.borderSoft}`,boxShadow:`0 16px 32px rgba(0,0,0,.55), 0 0 18px ${e.primary}22`,overflow:"hidden"},children:[t.jsx("button",{onClick:i,style:{width:"100%",display:"flex",alignItems:"center",justifyContent:"space-between",padding:"var(--card-pad)",paddingRight:54,background:"transparent",border:"none",cursor:"pointer"},children:t.jsxs("div",{style:{display:"flex",flexDirection:"column",gap:6,textAlign:"left"},children:[t.jsx("div",{style:{fontSize:"var(--menu-title)",fontWeight:900,letterSpacing:.6,textTransform:"uppercase",color:e.primary,textShadow:`0 0 10px ${e.primary}55`},children:s}),t.jsx("div",{style:{fontSize:"var(--menu-sub)",lineHeight:1.35,color:e.textSoft,fontWeight:700},children:a})]})}),t.jsx("button",{type:"button",className:"stats-shell-info-btn",onClick:n=>{n.stopPropagation(),r?.()},"aria-label":"Informations",style:{position:"absolute",right:10,top:"50%",transform:"translateY(-50%)"},children:"i"})]})}function P({mode:s,theme:a,onClose:e}){const i=s==="players"?"Joueurs":s==="locals"?"Profils locaux":s==="rankings"?"Classements":s==="teams"?"Équipes":s==="history"?"Historique":"Sync & partage",r=s==="players"?"Centre de stats du joueur actif (onglets Match / Fun / Training / Défis).":s==="locals"?"Centre de stats multi-profils (mêmes onglets Match / Fun / Training / Défis) — comme Darts Counter.":s==="rankings"?"Classements calculés sur tes matchs baby-foot (points, goal diff, etc.).":s==="teams"?"Stats équipes par composition réelle (Team A / Team B).":s==="history"?"Liste des matchs terminés avec filtres période et mode (1v1 / 2v2 / 2v1).":"Export/import et synchronisation entre appareils (cloud, device-to-device).";return t.jsx("div",{onClick:e,style:{position:"fixed",inset:0,background:"rgba(0,0,0,0.62)",display:"grid",placeItems:"center",padding:16,zIndex:1e3},children:t.jsxs("div",{onClick:n=>n.stopPropagation(),style:{width:"min(520px, 100%)",borderRadius:18,border:`1px solid ${a.borderSoft}`,background:a.card,boxShadow:`0 24px 60px rgba(0,0,0,.70), 0 0 22px ${a.primary}22`,padding:14},children:[t.jsxs("div",{style:{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10},children:[t.jsx("div",{style:{fontWeight:950,letterSpacing:.6,color:a.primary,textTransform:"uppercase"},children:i}),t.jsx("button",{onClick:e,style:{border:`1px solid ${a.primary}77`,background:"transparent",color:a.text,borderRadius:999,padding:"6px 10px",fontWeight:900,cursor:"pointer"},children:"Fermer"})]}),t.jsx("div",{style:{marginTop:10,color:a.textSoft,fontWeight:800,lineHeight:1.35,fontSize:13},children:r})]})})}export{q as default};
