import{R as p,j as e}from"./index-J6u77tsg.js";import{o as y,u as m,B as u}from"./App-Cbie6kdq.js";import{P as f}from"./ProfileAvatar-DEuym1y9.js";import{P as b,r as g}from"./ProfileStarRing-CJSPfMQ_.js";import{bD as S}from"./logo-foot-DPPYxvWC.js";import{c as v}from"./molkkyStats-DRUS7GrW.js";import"./challengeCloudflareApi-Bo8xNOMl.js";import"./tvNativeAppBridge-B63FzdY0.js";import"./storageVault-BZ_oROT5.js";import"./organizationWorkspace-B5U-KbNj.js";import"./canonicalAccountProfile-C2y7UGLr.js";import"./x01CanonicalProjection-BThvRzMX.js";import"./x01CanonicalIndexStoreV2-Cg6vpnhO.js";import"./x01StatsContext-BgpJ7wBH.js";import"./statsNormalized-BOi7IXfI.js";function Y({store:i,go:s}){const{theme:t}=y(),{t:a}=m(),r=i?.profiles??[],o=i?.activeProfileId??null,l=r.find(h=>h.id===o)??r[0]??null;p.useMemo(()=>v(i?.history||[]),[i?.history]);const x=l?a("statsShell.players.titleActivePrefix","MÖLKKY — STATS ")+l.name:a("statsShell.players.titleDefault","MÖLKKY — STATS"),[c,n]=p.useState(null);return e.jsxs("div",{className:"stats-shell-page container",style:{minHeight:"100vh",display:"flex",flexDirection:"column",paddingTop:16,paddingBottom:0,alignItems:"center",background:t.bg,color:t.text},children:[e.jsx("style",{children:`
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

        .stats-shell-card {
          position: relative;
        }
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
          border: 1px solid ${t.primary}88;
          background: radial-gradient(
            circle at 30% 30%,
            ${t.primary}33,
            rgba(0,0,0,0.85)
          );
          color: #fff;
          display: grid;
          place-items: center;
          font-size: 17px;
          font-weight: 700;
          box-shadow:
            0 0 0 1px ${t.primary}33,
            0 0 10px ${t.primary}55;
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
            ${t.primary}66,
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
            0 0 0 1px ${t.primary}77,
            0 0 16px ${t.primary}88;
          opacity: 1;
        }
        .stats-shell-info-btn:active {
          transform: translateY(0) scale(0.98);
          box-shadow:
            0 0 0 1px ${t.primary}aa,
            0 0 8px ${t.primary}aa;
        }
        @keyframes statsInfoGlow {
          0%, 100% {
            opacity: 0.06;
            transform: scale(0.9);
          }
          50% {
            opacity: 0.25;
            transform: scale(1.05);
          }
        }
      `}),e.jsxs("div",{style:{width:"100%",maxWidth:"none",paddingInline:0,marginBottom:16},children:[e.jsxs("div",{style:{position:"relative",width:"100%",minWidth:0},children:[e.jsx("img",{src:S,alt:"Statistics Center",draggable:!1,style:{width:"100%",maxWidth:"none",height:"auto",display:"block",filter:`drop-shadow(0 0 14px ${t.primary}55)`}}),e.jsx("div",{style:{position:"absolute",left:6,top:"50%",transform:"translateY(-50%)",zIndex:5},children:e.jsx(u,{onClick:()=>s("games")})})]}),e.jsxs("div",{style:{marginTop:8,display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,paddingInline:8},children:[e.jsx("div",{style:{fontSize:13,lineHeight:1.35,color:t.textSoft,maxWidth:320},children:a("statsShell.subtitle","Analyse tes performances, ton historique et synchronise tes stats.")}),e.jsx("button",{onClick:()=>s("sync_center"),style:{borderRadius:999,border:`1px solid ${t.primary}`,padding:"6px 12px",fontSize:11,fontWeight:700,letterSpacing:.5,textTransform:"uppercase",background:t.card,color:t.primary,boxShadow:`0 0 12px ${t.primary}55`,cursor:"pointer",whiteSpace:"nowrap",flexShrink:0},children:a("statsShell.syncButton","Sync & partage")})]})]}),e.jsxs("div",{className:"stats-shell-list",style:{width:"100%",maxWidth:"none",display:"flex",flexDirection:"column",gap:"var(--menu-gap)",paddingInline:12},children:[e.jsx(k,{profile:l,label:x,theme:t,onClick:()=>{l&&s("molkky_stats_players",{playerId:l.id,initialPlayerId:l.id})},onInfo:()=>n("active")}),e.jsx(d,{title:a("statsShell.locals.title","PROFILS LOCAUX"),subtitle:a("statsShell.locals.subtitle","Accède aux mêmes vues de stats pour tous les profils locaux."),theme:t,onClick:()=>{s("molkky_stats_locals")},onInfo:()=>n("locals")}),e.jsx(d,{title:"CLASSEMENTS",subtitle:"Classements globaux Mölkky (records, victoires, moyennes, etc.).",theme:t,onClick:()=>s("molkky_stats_leaderboards"),onInfo:()=>n("leaderboards")}),e.jsx(d,{title:a("statsShell.history.title","HISTORIQUE"),subtitle:a("statsShell.history.subtitle","Toutes tes parties Mölkky et reprise des parties en cours."),theme:t,onClick:()=>s("molkky_stats_history"),onInfo:()=>n("history")}),e.jsx(d,{title:a("statsShell.sync.title","SYNC & PARTAGE"),subtitle:a("statsShell.sync.subtitle","Export / import de stats, sync entre appareils et via le cloud."),theme:t,onClick:()=>s("sync_center"),onInfo:()=>n("sync")})]}),e.jsx("div",{style:{height:80}}),c&&e.jsx(w,{mode:c,theme:t,t:a,onClose:()=>n(null)})]})}function k({profile:i,label:s,theme:t,onClick:a,onInfo:r}){return e.jsxs("div",{className:"stats-shell-card",style:{position:"relative",borderRadius:16,background:t.card,border:`1px solid ${t.borderSoft}`,boxShadow:`0 16px 32px rgba(0,0,0,.55), 0 0 18px ${t.primary}22`,overflow:"hidden"},children:[e.jsx("button",{onClick:a,style:{width:"100%",display:"flex",alignItems:"center",justifyContent:"space-between",padding:"var(--card-pad)",paddingRight:54,background:"transparent",border:"none",cursor:"pointer"},children:e.jsxs("div",{style:{display:"flex",alignItems:"center",gap:10},children:[e.jsx(j,{profile:i,theme:t}),e.jsx("div",{style:{fontSize:"var(--menu-title)",fontWeight:900,letterSpacing:.6,textTransform:"uppercase",color:t.primary,textShadow:`0 0 10px ${t.primary}55`,whiteSpace:"normal",overflow:"hidden",textAlign:"left"},children:s})]})}),e.jsx("button",{type:"button",className:"stats-shell-info-btn",onClick:o=>{o.stopPropagation(),r?.()},"aria-label":"Informations",style:{position:"absolute",right:10,top:"50%",transform:"translateY(-50%)"},children:"i"})]})}function j({profile:i,theme:s}){const o=i?.stats||{},l=typeof o.avg3=="number"&&!Number.isNaN(o.avg3)?o.avg3:0;return e.jsxs("div",{style:{position:"relative",width:44,height:44,flexShrink:0},children:[e.jsx("div",{"aria-hidden":!0,style:{position:"absolute",left:-11,top:-11,width:44+(6+10/2)*2,height:44+(6+10/2)*2,pointerEvents:"none"},children:e.jsx(b,{profile:i,anchorSize:44,gapPx:-2,starSize:10,stepDeg:10,rotationDeg:0,avg3d:g(i)||l,animateGlow:!0})}),e.jsxs("div",{style:{position:"absolute",inset:0,borderRadius:"50%",border:`2px solid ${s.primary}88`,boxShadow:`0 0 14px ${s.primary}55`,overflow:"hidden",background:"#000"},children:[i&&i.avatarDataUrl?e.jsx("img",{src:i.avatarDataUrl,alt:i.name,style:{width:"100%",height:"100%",objectFit:"cover"},draggable:!1}):e.jsx(f,{size:44,dataUrl:void 0,label:i?.name?.[0]?.toUpperCase()||"?",showStars:!1}),e.jsx("div",{style:{position:"absolute",inset:0,borderRadius:"50%",boxShadow:`inset 0 0 0 2px ${s.primary}40`,pointerEvents:"none"}})]})]})}function d({title:i,subtitle:s,theme:t,onClick:a,onInfo:r}){return e.jsxs("div",{className:"stats-shell-card",style:{position:"relative",borderRadius:16,background:t.card,border:`1px solid ${t.borderSoft}`,boxShadow:`0 16px 32px rgba(0,0,0,.55), 0 0 18px ${t.primary}22`,overflow:"hidden"},children:[e.jsx("button",{onClick:a,style:{width:"100%",display:"flex",alignItems:"center",justifyContent:"space-between",padding:"var(--card-pad)",paddingRight:54,background:"transparent",border:"none",cursor:"pointer"},children:e.jsxs("div",{style:{display:"flex",flexDirection:"column",gap:3,textAlign:"left"},children:[e.jsx("div",{style:{fontSize:"var(--menu-title)",fontWeight:900,letterSpacing:.6,textTransform:"uppercase",color:t.primary,textShadow:`0 0 10px ${t.primary}55`,whiteSpace:"normal",overflow:"hidden"},children:i}),e.jsx("div",{style:{fontSize:"var(--menu-sub)",color:t.textSoft,lineHeight:1.3,maxWidth:360,whiteSpace:"normal",overflow:"hidden"},children:s})]})}),e.jsx("button",{type:"button",className:"stats-shell-info-btn",onClick:o=>{o.stopPropagation(),r?.()},"aria-label":"Informations",style:{position:"absolute",right:10,top:"50%",transform:"translateY(-50%)"},children:"i"})]})}function w({mode:i,theme:s,t,onClose:a}){let r="",o="";switch(i){case"active":r=t("statsShell.info.active.title","STATS — Joueur actif (Mölkky)"),o=t("statsShell.info.active.body","Accède aux statistiques Mölkky du joueur actif : records, moyennes, victoires, historique.");break;case"locals":r=t("statsShell.info.locals.title","STATS — Profils locaux (Mölkky)"),o=t("statsShell.info.locals.body","Retrouve les mêmes vues de statistiques Mölkky pour tous les profils locaux et compare leurs performances.");break;case"leaderboards":r=t("statsShell.info.leaderboards.title","CLASSEMENTS (Mölkky)"),o=t("statsShell.info.leaderboards.body","Classements globaux Mölkky : records, top vainqueurs, top moyennes, winrate, etc.");break;case"history":r=t("statsShell.info.history.title","HISTORIQUE (Mölkky)"),o=t("statsShell.info.history.body","Liste complète de l'historique des parties Mölkky avec accès au détail de chaque match.");break;case"sync":r=t("statsShell.info.sync.title","SYNC & PARTAGE"),o=t("statsShell.info.sync.body","Centralise toutes les options d’export / import : fichiers, JSON, sync directe entre appareils et synchronisation via le cloud.");break}return e.jsx("div",{style:{position:"fixed",left:0,right:0,top:0,bottom:0,display:"flex",alignItems:"center",justifyContent:"center",pointerEvents:"none",zIndex:999},children:e.jsxs("div",{style:{maxWidth:420,marginInline:16,borderRadius:18,background:s.card,border:`1px solid ${s.borderSoft}`,boxShadow:"0 18px 40px rgba(0,0,0,.85)",padding:14,pointerEvents:"auto"},children:[e.jsx("div",{style:{fontSize:14,fontWeight:800,color:s.primary,marginBottom:6,textTransform:"uppercase",letterSpacing:.6},children:r}),e.jsx("div",{style:{fontSize:12.5,lineHeight:1.4,color:s.textSoft,marginBottom:10},children:o}),e.jsx("div",{style:{textAlign:"right"},children:e.jsx("button",{onClick:a,style:{borderRadius:999,border:"none",padding:"6px 16px",fontSize:12.5,fontWeight:700,background:s.primary,color:"#000",cursor:"pointer",boxShadow:`0 0 14px ${s.primary}55`},children:t("statsShell.info.close","Fermer")})})]})})}export{Y as default};
