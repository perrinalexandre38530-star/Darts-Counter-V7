import{R as x,j as e}from"./index-J6u77tsg.js";import{P as h}from"./AdSlot-Cts3uxlP.js";import{o as m,u as b,B as f}from"./App-Cbie6kdq.js";import{P as g}from"./ProfileAvatar-DEuym1y9.js";import{P as y,r as S}from"./ProfileStarRing-CJSPfMQ_.js";import{bD as v}from"./logo-foot-DPPYxvWC.js";import"./challengeCloudflareApi-Bo8xNOMl.js";import"./tvNativeAppBridge-B63FzdY0.js";import"./storageVault-BZ_oROT5.js";import"./organizationWorkspace-B5U-KbNj.js";import"./canonicalAccountProfile-C2y7UGLr.js";import"./x01CanonicalProjection-BThvRzMX.js";import"./x01CanonicalIndexStoreV2-Cg6vpnhO.js";import"./x01StatsContext-BgpJ7wBH.js";import"./statsNormalized-BOi7IXfI.js";function G({store:n,go:s}){const{theme:t}=m(),{t:i}=b(),o=n?.profiles??[],a=n?.activeProfileId??null,r=o.find(u=>u.id===a)??o[0]??null,c=r?i("statsShell.players.titleActivePrefix","STATS ")+r.name:i("statsShell.players.titleDefault","STATS JOUEURS"),[p,l]=x.useState(null);return e.jsxs("div",{className:"stats-shell-page container",style:{minHeight:"100vh",display:"flex",flexDirection:"column",paddingTop:16,paddingBottom:0,alignItems:"center",background:t.bg,color:t.text},children:[e.jsx("style",{children:`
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
      `}),e.jsxs("div",{style:{width:"100%",maxWidth:"none",paddingInline:0,marginBottom:16},children:[e.jsxs("div",{style:{position:"relative",width:"100%",minWidth:0},children:[e.jsx("img",{src:v,alt:"Statistics Center",draggable:!1,style:{width:"100%",maxWidth:"none",height:"auto",display:"block",filter:`drop-shadow(0 0 14px ${t.primary}55)`}}),e.jsx("div",{style:{position:"absolute",left:6,top:"50%",transform:"translateY(-50%)",zIndex:5},children:e.jsx(f,{onClick:()=>s("pingpong_menu")})})]}),e.jsx(h,{placement:"stats",slotKey:"page-stats-pingpong-under-header",style:{marginTop:10,marginBottom:10,paddingInline:8}}),e.jsxs("div",{style:{marginTop:8,display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,paddingInline:8},children:[e.jsx("div",{style:{fontSize:13,lineHeight:1.35,color:t.textSoft,maxWidth:320},children:i("statsShell.subtitle","Analyse tes performances, ton training, ton historique et synchronise tes stats.")}),e.jsx("button",{onClick:()=>s("sync_center"),style:{borderRadius:999,border:`1px solid ${t.primary}`,padding:"6px 12px",fontSize:11,fontWeight:700,letterSpacing:.5,textTransform:"uppercase",background:t.card,color:t.primary,boxShadow:`0 0 12px ${t.primary}55`,cursor:"pointer",whiteSpace:"nowrap",flexShrink:0},children:i("statsShell.syncButton","Sync & partage")})]})]}),e.jsxs("div",{className:"stats-shell-list",style:{width:"100%",maxWidth:"none",display:"flex",flexDirection:"column",gap:"var(--menu-gap)",paddingInline:12},children:[e.jsx(j,{profile:r,label:c,theme:t,onClick:()=>{r&&s("statsHub",{tab:"stats",mode:"active",initialPlayerId:r.id,playerId:r.id,initialStatsSubTab:"dashboard"})},onInfo:()=>l("active")}),e.jsx(d,{title:i("statsShell.locals.title","PROFILS LOCAUX"),subtitle:i("statsShell.locals.subtitle","Accède aux mêmes vues de stats pour tous les profils locaux."),theme:t,onClick:()=>{s("statsHub",{tab:"stats",mode:"locals",initialPlayerId:null})},onInfo:()=>l("locals")}),e.jsx(d,{title:"CLASSEMENTS",subtitle:"Classements globaux par mode de jeu (X01 multi, Cricket, Killer, etc.).",theme:t,onClick:()=>s("stats_leaderboards"),onInfo:()=>l("leaderboards")}),e.jsx(d,{title:i("statsShell.training.title","TRAINING"),subtitle:i("statsShell.training.subtitle","Stats complètes de tes sessions Training X01 et Tour de l’horloge."),theme:t,onClick:()=>s("statsHub",{tab:"training"}),onInfo:()=>l("training")}),e.jsx(d,{title:i("statsShell.online.title","ONLINE"),subtitle:i("statsShell.online.subtitle",'Stats de tes parties Online (quand tu joues en mode "Online").'),theme:t,onClick:()=>s("stats_online"),onInfo:()=>l("online")}),e.jsx(d,{title:i("statsShell.history.title","HISTORIQUE"),subtitle:i("statsShell.history.subtitle","Toutes tes parties et reprise des parties en cours."),theme:t,onClick:()=>s("pingpong_stats_history"),onInfo:()=>l("history")}),e.jsx(d,{title:i("statsShell.sync.title","SYNC & PARTAGE"),subtitle:i("statsShell.sync.subtitle","Export / import de stats, sync entre appareils et via le cloud."),theme:t,onClick:()=>s("sync_center"),onInfo:()=>l("sync")})]}),e.jsx("div",{style:{height:80}}),p&&e.jsx(A,{mode:p,theme:t,t:i,onClose:()=>l(null)})]})}function j({profile:n,label:s,theme:t,onClick:i,onInfo:o}){return e.jsxs("div",{className:"stats-shell-card",style:{position:"relative",borderRadius:16,background:t.card,border:`1px solid ${t.borderSoft}`,boxShadow:`0 16px 32px rgba(0,0,0,.55), 0 0 18px ${t.primary}22`,overflow:"hidden"},children:[e.jsx("button",{onClick:i,style:{width:"100%",display:"flex",alignItems:"center",justifyContent:"space-between",padding:"var(--card-pad)",paddingRight:54,background:"transparent",border:"none",cursor:"pointer"},children:e.jsxs("div",{style:{display:"flex",alignItems:"center",gap:10},children:[e.jsx(w,{profile:n,theme:t}),e.jsx("div",{style:{fontSize:"var(--menu-title)",fontWeight:900,letterSpacing:.6,textTransform:"uppercase",color:t.primary,textShadow:`0 0 10px ${t.primary}55`,whiteSpace:"normal",overflow:"hidden",textAlign:"left"},children:s})]})}),e.jsx("button",{type:"button",className:"stats-shell-info-btn",onClick:a=>{a.stopPropagation(),o?.()},"aria-label":"Informations",style:{position:"absolute",right:10,top:"50%",transform:"translateY(-50%)"},children:"i"})]})}function w({profile:n,theme:s}){const a=n?.stats||{},r=typeof a.avg3=="number"&&!Number.isNaN(a.avg3)?a.avg3:0;return e.jsxs("div",{style:{position:"relative",width:44,height:44,flexShrink:0},children:[e.jsx("div",{"aria-hidden":!0,style:{position:"absolute",left:-11,top:-11,width:44+(6+10/2)*2,height:44+(6+10/2)*2,pointerEvents:"none"},children:e.jsx(y,{profile:n,anchorSize:44,gapPx:-2,starSize:10,stepDeg:10,rotationDeg:0,avg3d:S(n)||r,animateGlow:!0})}),e.jsxs("div",{style:{position:"absolute",inset:0,borderRadius:"50%",border:`2px solid ${s.primary}88`,boxShadow:`0 0 14px ${s.primary}55`,overflow:"hidden",background:"#000"},children:[n&&n.avatarDataUrl?e.jsx("img",{src:n.avatarDataUrl,alt:n.name,style:{width:"100%",height:"100%",objectFit:"cover"},draggable:!1}):e.jsx(g,{size:44,dataUrl:void 0,label:n?.name?.[0]?.toUpperCase()||"?",showStars:!1}),e.jsx("div",{style:{position:"absolute",inset:0,borderRadius:"50%",boxShadow:`inset 0 0 0 2px ${s.primary}40`,pointerEvents:"none"}})]})]})}function d({title:n,subtitle:s,theme:t,onClick:i,onInfo:o}){return e.jsxs("div",{className:"stats-shell-card",style:{position:"relative",borderRadius:16,background:t.card,border:`1px solid ${t.borderSoft}`,boxShadow:`0 16px 32px rgba(0,0,0,.55), 0 0 18px ${t.primary}22`,overflow:"hidden"},children:[e.jsx("button",{onClick:i,style:{width:"100%",display:"flex",alignItems:"center",justifyContent:"space-between",padding:"var(--card-pad)",paddingRight:54,background:"transparent",border:"none",cursor:"pointer"},children:e.jsxs("div",{style:{display:"flex",flexDirection:"column",gap:3,textAlign:"left"},children:[e.jsx("div",{style:{fontSize:"var(--menu-title)",fontWeight:900,letterSpacing:.6,textTransform:"uppercase",color:t.primary,textShadow:`0 0 10px ${t.primary}55`,whiteSpace:"normal",overflow:"hidden"},children:n}),e.jsx("div",{style:{fontSize:"var(--menu-sub)",color:t.textSoft,lineHeight:1.3,maxWidth:360,whiteSpace:"normal",overflow:"hidden"},children:s})]})}),e.jsx("button",{type:"button",className:"stats-shell-info-btn",onClick:a=>{a.stopPropagation(),o?.()},"aria-label":"Informations",style:{position:"absolute",right:10,top:"50%",transform:"translateY(-50%)"},children:"i"})]})}function A({mode:n,theme:s,t,onClose:i}){let o="",a="";switch(n){case"active":o=t("statsShell.info.active.title","STATS — Joueur actif"),a=t("statsShell.info.active.body","Accède aux statistiques complètes du joueur sélectionné : vue générale, stats locales, online et training pour tous les modes (X01, Cricket, etc.).");break;case"locals":o=t("statsShell.info.locals.title","STATS — Profils locaux"),a=t("statsShell.info.locals.body","Retrouve les mêmes vues de statistiques pour tous les profils enregistrés sur cet appareil et compare leurs performances.");break;case"leaderboards":o=t("statsShell.info.leaderboards.title","CLASSEMENTS"),a=t("statsShell.info.leaderboards.body","Vue dédiée aux classements globaux : tous les profils sont comparés pour chaque mode de jeu (X01 multi, Cricket, Killer, etc.).");break;case"training":o=t("statsShell.info.training.title","TRAINING"),a=t("statsShell.info.training.body","Analyse détaillée de tes séances d'entraînement : Training X01, Tour de l’horloge, progression globale et par segment.");break;case"online":o=t("statsShell.info.online.title","ONLINE"),a=t("statsShell.info.online.body","Analyse complète de tes matchs joués en mode Online : sessions, moyennes, gros scores, classement et progression.");break;case"history":o=t("statsShell.info.history.title","HISTORIQUE"),a=t("statsShell.info.history.body","Liste complète de l'historique de tes parties locales avec reprise des parties en cours et accès au détail de chaque match.");break;case"sync":o=t("statsShell.info.sync.title","SYNC & PARTAGE"),a=t("statsShell.info.sync.body","Centralise toutes les options d’export / import : fichiers, JSON, sync directe entre appareils et synchronisation via le cloud.");break}return e.jsx("div",{style:{position:"fixed",left:0,right:0,top:0,bottom:0,display:"flex",alignItems:"center",justifyContent:"center",pointerEvents:"none",zIndex:999},children:e.jsxs("div",{style:{maxWidth:420,marginInline:16,borderRadius:18,background:s.card,border:`1px solid ${s.borderSoft}`,boxShadow:"0 18px 40px rgba(0,0,0,.85)",padding:14,pointerEvents:"auto"},children:[e.jsx("div",{style:{fontSize:14,fontWeight:800,color:s.primary,marginBottom:6,textTransform:"uppercase",letterSpacing:.6},children:o}),e.jsx("div",{style:{fontSize:12.5,lineHeight:1.4,color:s.textSoft,marginBottom:10},children:a}),e.jsx("div",{style:{textAlign:"right"},children:e.jsx("button",{onClick:i,style:{borderRadius:999,border:"none",padding:"6px 16px",fontSize:12.5,fontWeight:700,background:s.primary,color:"#000",cursor:"pointer",boxShadow:`0 0 14px ${s.primary}55`},children:t("statsShell.info.close","Fermer")})})]})})}export{G as default};
