import {supabase} from '../lib/supabaseClient';
import {ChallengeContextHub} from '../components/challenge/ChallengeContextHub';
import {useContextRoomNotifications} from '../components/challenge/useContextRoomNotifications';
import {isContextMode,type ContextMode} from '../lib/challengeContextOnline';
import {legacyOnlineKey,parseLegacyOnlineKey,legacyOnlineLabel} from '../lib/challengeLegacyOnline';
import {useChallengeNotifications,ChallengeNotificationInbox} from '../components/challenge/ChallengeOnlineNotifications';
import {ChallengeOnlineActivity,ChallengePeriodDetail,OnlineVerifiedLabel,type ChallengeActivityEvent} from '../components/challenge/ChallengeOnlineActivity';
import type {OnlinePeriod} from '../lib/challengeOnlinePeriods';
import ChallengeOnlineDuels,{OnlineReplayActions,OnlineReplayImport} from '../components/challenge/ChallengeOnlineDuels';
import {onlineReplayRules,replayGameConfig,type OnlineBenchmark} from '../lib/challengeOnlineReplay';
import {createOnlineDuelCloud} from '../lib/challengeCloudflareApi';
import {getChallengeOnlineUserId,isChallengeProfileLinkedToUser} from '../lib/challengeLeaderboard';
import {CHALLENGE_MODE_OPTIONS} from '../lib/challengeUnifiedCatalog';
import {arcadeOnlineLabel,arcadeOnlineConfigLabel,parseArcadeOnlineKey,arcadeOnlineEligible,arcadeOnlineObjective,arcadeOnlineMin,isReplayOnlineTarget} from '../lib/challengeArcadeOnline';
import {fetchChallengeCatalogCloud,fetchChallengeStandingsCloud} from '../lib/challengeCloudflareApi';
import {impactKey,impactConfigFromKey,impactName} from '../lib/challengeTripleImpact';
import {CHALLENGE_ARCADE_CATALOG} from '../lib/challengeArcadeCatalog';
import {parseFishConfigKey,fishConfigKey,fishDarts,fishMinutes,fishAttempts,type FishConfig} from '../lib/challengeFishTheFish';
import {chainDetailJournal} from '../lib/challengeChainDetail';
import {useLangOptional} from '../contexts/LangContext';
import {chainUi,localizedChainFormat} from '../i18n/challengeChainTranslations';
import {CHAIN_KEYS,CHAIN_VARIANTS,chainLabel,chainOnlineTarget,chainOnlineVisits,chainKey,parseChainOnlineTarget,type ChainConfig,type ChainVariant,type ChainFormat} from '../lib/challengeChains';
import React from 'react';
import './ChallengeOnlineShowcase.css';
import {ChallengeOnlinePodium,ChallengeOnlineCompare,onlineFlag} from '../components/challenge/ChallengeOnlineShowcase';
import BackDot from '../components/BackDot';
import { useTheme } from '../contexts/ThemeContext';
import { useStore } from '../contexts/StoreContext';
import { useFullscreenPlay } from '../hooks/useFullscreenPlay';
import {
  fetchChallengeLeaderboard,
  fetchChallengeLeaderboardDetail,
  listChallengeTeamScopes,
  syncChallengeAccountIdentity,
  type ChallengeLeaderboardDetail,
  type ChallengeLeaderboardRow,
  type ChallengeLeaderboardTeam,
} from '../lib/challengeLeaderboard';
import { challengeOnlineTargetLabel, exerciseTitle } from '../lib/challengeExercises';

const TARGETS=[...Array.from({length:20},(_,i)=>String(i+1)),'bull'];
const VISITS=[5,10,15,20,30,50,100];
const RULES=['all','single','double','triple','bull'];
const PERIOD_LABELS:Record<OnlinePeriod,string>={all:'GLOBAL',week:'SEMAINE',month:'MOIS',year:'ANNÉE'};
function OnlineNavIcon({tab}:{tab:'catalog'|'rank'|'activity'|'duels'|'multi'}){return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{tab==='catalog'?<><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>:tab==='rank'?<><path d="M7 3h10v6a5 5 0 0 1-10 0V3ZM7 5H3v2a4 4 0 0 0 4 4m10-6h4v2a4 4 0 0 1-4 4m-5 3v5m-4 2h8"/></>:tab==='multi'?<><circle cx="9" cy="8" r="3"/><circle cx="18" cy="10" r="2"/><path d="M3 20v-3a6 6 0 0 1 12 0v3M16 15a4 4 0 0 1 5 4v1"/></>:tab==='activity'?<path d="M2 12h5l3-7 4 14 3-7h5"/>:<><path d="m3 3 4 1 11 11-3 3L4 7 3 3Zm14 14 4 4m-4-1 3-3M21 3l-4 1-5 5m-3 3-3 3 3 3 3-3m-5 2-4 4m1-4 3 3"/></>}</svg>}

const ruleLabel=(v:string)=>v==='arcade'?'CHALLENGE':v==='single'?'S':v==='double'?'D':v==='triple'?'T':v==='bull'||v==='bull25'||v==='bull50'?'BULL':'TOUS';

function FilterIcon(){return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"/><circle cx="8" cy="6" r="1.8"/><circle cx="15" cy="12" r="1.8"/><circle cx="12" cy="18" r="1.8"/></svg>}
function TargetIcon(){return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1.6"/></svg>}
function TurnsIcon(){return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3v4M18 3v4M4 9h16M5.5 6.5h13a1.5 1.5 0 0 1 1.5 1.5v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8A1.5 1.5 0 0 1 5.5 6.5Z"/></svg>}
function RuleIcon(){return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7 4v5c0 4.6-3 7.7-7 9-4-1.3-7-4.4-7-9V7l7-4Z"/><path d="m9 7-7 7-3-3"/></svg>}
function ScopeIcon(){return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18Z"/><path d="M3.5 12h17"/><path d="M12 3c2.4 2.5 3.6 5.5 3.6 9S14.4 18.5 12 21c-2.4-2.5-3.6-5.5-3.6-9S9.6 5.5 12 3Z"/></svg>}

export default function ChallengeLeaderboardPage({go,params}:{go:(tab:any,p?:any)=>void;params?:any}){
 useFullscreenPlay({enabled:true,lockBodyScroll:false});
 const theme=useTheme();
 const chainLang=useLangOptional()?.lang||'fr';
 const ct=(source:string)=>chainUi(chainLang,source);
 const targetLabel=(v:string)=>{const legacy=parseLegacyOnlineKey(v);if(legacy)return `${exerciseTitle(legacy)} · VALIDÉ`;const impact=impactConfigFromKey(v);if(impact)return 'TRIPLE IMPACT · '+impactName(impact.catalogVariant,impact.impactCustom);const generic=arcadeOnlineLabel(v);if(generic)return generic;const mode=CHALLENGE_ARCADE_CATALOG.find(x=>v.startsWith('arcade-'+x.id+'-'));if(mode&&mode.id!=='fish-the-fish'&&mode.id!=='dont-break-the-chain')return mode.title;const fish=parseFishConfigKey(v);if(fish)return 'FISH THE FISH';const chain=parseChainOnlineTarget(v);return chain?`${chain.config.chainVariant==='hybrid'?ct('FREE HYBRIDE')+' · ':''}${ct(chainLabel(chain.key))} · ${localizedChainFormat(chainLang,chain.config)}`:challengeOnlineTargetLabel(v);};
 const {store}=useStore();
 const profiles=store?.profiles||[];
 const usePrefilter=params?.prefilter===true;
 const [target,setTarget]=React.useState(String(usePrefilter&&params?.target?params.target:'20'));
 const [rule,setRule]=React.useState(String(usePrefilter&&params?.rule?params.rule:'all'));
 const [visits,setVisits]=React.useState(Math.max(1,Number(usePrefilter&&params?.visits?params.visits:20)));
 const [catalogOpen,setCatalogOpen]=React.useState(!usePrefilter);
 const [contextOpen,setContextOpen]=React.useState(isContextMode(params?.contextMode));
 const [contextMode,setContextMode]=React.useState<ContextMode>(isContextMode(params?.contextMode)?params.contextMode:'architects-duel');
 const [contextSection,setContextSection]=React.useState<'rooms'|'results'>(params?.contextResults?'results':'rooms');
 const openContext=(mode:ContextMode,section:'rooms'|'results'='results')=>{setContextMode(mode);setContextSection(section);setContextOpen(true);setCatalogOpen(true);setDuelsOpen(false);setActivityOpen(false);setFiltersOpen(false);};
 const notifications=useChallengeNotifications();
 const [focusDuel,setFocusDuel]=React.useState('');
 const [duelsOpen,setDuelsOpen]=React.useState(params?.duelsOpen===true);
 const [activityOpen,setActivityOpen]=React.useState(false);
 const [period,setPeriod]=React.useState<OnlinePeriod>('all');
 const [periodDetail,setPeriodDetail]=React.useState<ChallengeLeaderboardRow|null>(null);
 const [duelStatus,setDuelStatus]=React.useState('');
 const [actionBusy,setActionBusy]=React.useState(false);
 const candidateRules=onlineReplayRules(target);
 const replayRules=candidateRules&&candidateRules.rule===rule&&candidateRules.visits===visits?candidateRules:null;
 const [recordAction,setRecordAction]=React.useState<ChallengeLeaderboardRow|null>(null);
 const [accountUid,setAccountUid]=React.useState<string|null>(null);
 const roomNotifications=useContextRoomNotifications(accountUid);
 React.useEffect(()=>{let alive=true,authChanged=false;const {data}=supabase.auth.onAuthStateChange((_event,session)=>{authChanged=true;if(alive)setAccountUid(session?.user?.id||null)});void getChallengeOnlineUserId().then(uid=>{if(alive&&!authChanged)setAccountUid(uid)}).catch(()=>{});return()=>{alive=false;data.subscription.unsubscribe()}},[]);
 const startReplay=async(key:string,duelId?:string,benchmark?:OnlineBenchmark)=>{
  if(actionBusy)return;setActionBusy(true);setDuelStatus('');
  try{const uid=await getChallengeOnlineUserId();const profile=uid&&profiles.find((p:any)=>!p.isBot&&isChallengeProfileLinkedToUser(p,uid));
   if(!profile)throw new Error('Connectez votre compte ONLINE et liez votre profil joueur dans PROFILS.');
   const config=replayGameConfig(key,String(profile.id),duelId,benchmark);if(!config)throw new Error('Ce règlement ne peut pas être rejoué à l’identique.');
   go('challenge_play',{config,returnTab:'challenge_leaderboard',returnParams:{from:params?.from,prefilter:true,target:key,rule:'arcade',visits:config.visits,duelsOpen:!!duelId}});
  }catch(e:any){setDuelStatus(e.message||'Impossible de lancer le challenge.')}finally{setActionBusy(false)}
 };
 const invite=async(row:ChallengeLeaderboardRow)=>{
  if(actionBusy)return;if(!window.confirm(`Envoyer un défi à ${row.displayName} sur ce règlement ? Votre meilleur résultat public sera figé comme objectif.`))return;
  setActionBusy(true);setDuelStatus('');try{const result=await createOnlineDuelCloud(target,row.userId);if(!result.available||!result.data?.ok)throw new Error('Défi non envoyé : service ONLINE indisponible.');setRecordAction(null);setDuelStatus(result.data.existing?'Une invitation est déjà en attente.':'Défi envoyé ! Retrouvez-le dans MES DÉFIS.')}catch(e:any){setDuelStatus(e.message||'Défi non envoyé.')}finally{setActionBusy(false)}
 };
 const openShared=(key:string)=>{const r=onlineReplayRules(key);if(!r)return;setFormat({setMode:null,setTarget:null,legMode:null,legTarget:null});setTarget(r.target);setRule(r.rule);setVisits(r.visits);setScope('public');setContextOpen(false);setDuelsOpen(false);setActivityOpen(false);setPeriod('all');setCatalogOpen(false);};

 const [catalog,setCatalog]=React.useState<any[]>([]);
 const [catalogStatus,setCatalogStatus]=React.useState('');
 const [catalogMode,setCatalogMode]=React.useState('all');
 const [catalogPage,setCatalogPage]=React.useState(0);
 const [catalogMore,setCatalogMore]=React.useState(false);
 const [directoryPage,setDirectoryPage]=React.useState(0);
 const [directorySearch,setDirectorySearch]=React.useState('');
 const normalizeSearch=(v:string)=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 const directory=CHALLENGE_MODE_OPTIONS.filter(m=>normalizeSearch(`${m.title} ${m.family}`).includes(normalizeSearch(directorySearch)));
 const [catalogRevision,setCatalogRevision]=React.useState(0);
 const [rankPage,setRankPage]=React.useState(0);
 const [country,setCountry]=React.useState('');
 const [countries,setCountries]=React.useState<string[]>([]);
 const [personal,setPersonal]=React.useState<ChallengeLeaderboardRow|null>(null);
 const [participants,setParticipants]=React.useState<number|null>(null);
 const [rankMore,setRankMore]=React.useState(false);
 const [compare,setCompare]=React.useState<ChallengeLeaderboardRow[]>([]);

 const [format,setFormat]=React.useState({setMode:params?.setMode||null,setTarget:params?.setTarget||null,legMode:params?.legMode||null,legTarget:params?.legTarget||null});
 React.useEffect(()=>{if(!catalogOpen||duelsOpen||activityOpen||contextOpen)return;let alive=true;setCatalog([]);setCatalogMore(false);setCatalogStatus('Chargement…');fetchChallengeCatalogCloud(catalogMode,catalogPage).then(r=>{if(alive){setCatalog(r.data?.configurations||[]);setCatalogMore(!!r.data?.hasMore);setCatalogStatus(r.available&&r.data?.ok?'':'Catalogue ONLINE indisponible');}}).catch(()=>{if(alive)setCatalogStatus('Catalogue ONLINE indisponible')});return()=>{alive=false}},[catalogOpen,catalogMode,catalogPage,duelsOpen,activityOpen,contextOpen,catalogRevision]);
 const [scope,setScope]=React.useState<'public'|'team'>('public');
 const [teams,setTeams]=React.useState<ChallengeLeaderboardTeam[]>([]);
 const [teamKey,setTeamKey]=React.useState('');
 const [rows,setRows]=React.useState<ChallengeLeaderboardRow[]>([]);
 const [loading,setLoading]=React.useState(false);
 const [error,setError]=React.useState('');
 const [filtersOpen,setFiltersOpen]=React.useState(false);
 const [detail,setDetail]=React.useState<ChallengeLeaderboardDetail|null>(null);
 const [detailLoading,setDetailLoading]=React.useState(false);
 const [chainJournalPage,setChainJournalPage]=React.useState(0);
 const selectedTeam=teams.find(t=>t.key===teamKey)||null;
 const targetOptions=React.useMemo(()=>Array.from(new Set([target,...TARGETS])),[target]);
 const visitOptions=React.useMemo(()=>Array.from(new Set([visits,...VISITS])).sort((a,b)=>a-b),[visits]);
 const chainSelection=parseChainOnlineTarget(target);
 const fishSelection=parseFishConfigKey(target);
 const selectFish=(c:FishConfig)=>{setScope('public');setTarget(fishConfigKey(c));setRule('arcade');setVisits(fishDarts(c)/3);};
 const selectChain=(config:ChainConfig,key?:string)=>{setScope('public');setTarget(chainOnlineTarget(config,key||chainKey(config)));setRule('arcade');setVisits(chainOnlineVisits(config));};
 const defaultChain:ChainConfig={chainVariant:'hybrid',chainFormat:'rounds',chainDarts:30,catalogLine:20,chainGoal:10};
 const objective=React.useMemo(()=>({target,rule,visits,setMode:rule==='arcade'?null:format.setMode,setTarget:rule==='arcade'?null:format.setTarget,legMode:rule==='arcade'?null:format.legMode,legTarget:rule==='arcade'?null:format.legTarget}),[target,rule,visits,format]);

 const cycleInList=React.useCallback((values:Array<string|number>,current:string|number)=>{if(!values.length)return current;const index=values.findIndex(value=>String(value)===String(current));return values[(index+1+values.length)%values.length]??values[0]},[]);
 const cycleTarget=()=>rule==='arcade'?setFiltersOpen(true):setTarget(current=>String(cycleInList(TARGETS,current))); 
 const cycleVisits=()=>rule==='arcade'?setFiltersOpen(true):setVisits(current=>Number(cycleInList(visitOptions,current))); 
 const cycleRule=()=>rule==='arcade'?setFiltersOpen(true):setRule(current=>String(cycleInList(RULES,current))); 
 const cycleScope=React.useCallback(()=>{
  if(isReplayOnlineTarget(target)||parseChainOnlineTarget(target)||parseFishConfigKey(target)||!teams.length){setScope('public');return;}
  if(scope==='public'){
   setScope('team');
   if(!teamKey&&teams[0]) setTeamKey(teams[0].key);
   return;
  }
  const index=teams.findIndex(team=>team.key===teamKey);
  if(index===-1){
   setTeamKey(teams[0]?.key||'');
   return;
  }
  if(index>=teams.length-1){
   setScope('public');
   return;
  }
  setTeamKey(teams[index+1]?.key||teams[0]?.key||'');
 },[scope,teamKey,teams,target]);

 const refreshTeams=React.useCallback(async()=>{
  try{
   const official=await listChallengeTeamScopes();
   setTeams(official);
   setTeamKey(current=>current||official[0]?.key||'');
   return official;
  }catch(e){console.warn('[challenge leaderboard] teams',e);return [] as ChallengeLeaderboardTeam[]}
 },[]);

 const activeTeamKey=scope==='team'?teamKey:'';
 const detailRequest=React.useRef(0);
 React.useEffect(()=>{setFocusDuel('')},[accountUid]);
 React.useEffect(()=>{detailRequest.current++;setDetail(null);setDetailLoading(false);setPeriodDetail(null);setRecordAction(null);setCompare([]);return()=>{detailRequest.current++}},[accountUid,objective,scope,activeTeamKey,period,country]);
 const refreshVersion=React.useRef(0);
 React.useEffect(()=>{setRankPage(0);setCountry('');setCountries([]);setCompare([]);setRecordAction(null);setPeriodDetail(null)},[objective,scope,activeTeamKey]);

 const refresh=React.useCallback(async()=>{
  const version=++refreshVersion.current;setLoading(true);setError('');setRows([]);setPersonal(null);setParticipants(null);setRankMore(false);
  try{
   if(scope==='team'&&!activeTeamKey){setRows([]);return}
   const requestedScope=scope==='team'?{type:'team' as const,teamKey:activeTeamKey}:{type:'public' as const};
   const result=await fetchChallengeStandingsCloud(objective,requestedScope,rankPage,country,period);
   if(version!==refreshVersion.current)return;
   if(result.available&&result.data?.ok&&(period==='all'||result.data.period===period)){const d=result.data;setRows(d.rows||[]);setPersonal(d.personal||null);setParticipants(d.participants??null);setCountries(d.countries||[]);setRankMore(!!d.hasMore);}
   else if(period==='all'&&!country&&rankPage===0){const data=await fetchChallengeLeaderboard(objective,100,requestedScope);if(version===refreshVersion.current){setRows(data.slice(0,8));setError('Mode de secours : pagination et rang personnel indisponibles.');}}
   else throw new Error(period!=='all'?'PERIOD_UNAVAILABLE':'Classement Cloudflare indisponible');
  }catch(e:any){
   if(version!==refreshVersion.current)return;
   const msg=String(e?.message||'');
   setError(msg.includes('PRIVATE_TEAM')?'Classement privé réservé aux membres officiels de cette équipe.':period!=='all'?'Classement de période indisponible. Vérifiez le déploiement ONLINE P4.':'Classement indisponible pour le moment.');
  }finally{if(version===refreshVersion.current)setLoading(false)}
 },[objective,scope,activeTeamKey,rankPage,country,period,accountUid]);

 // P0 V10: l'ouverture du classement ne doit JAMAIS resynchroniser tout l'historique.
 // Les données ONLINE se chargent directement ; l'identité du compte est rafraîchie
 // en tâche séparée et ne bloque pas le premier rendu.
 React.useEffect(()=>{
  void refreshTeams();
  void syncChallengeAccountIdentity(profiles).catch((e)=>console.warn('[challenge leaderboard] identity sync',e));
 },[refreshTeams,profiles]);
 React.useEffect(()=>{if(!catalogOpen&&!duelsOpen&&!activityOpen)void refresh()},[refresh,catalogOpen,duelsOpen,activityOpen]);

 const hasMeaningfulStats=React.useCallback((data:ChallengeLeaderboardDetail)=>{
  const stats:any=data?.stats&&typeof data.stats==='object'?data.stats:{};
  const entries=[stats?.entries,stats?.dartLog,stats?.log,stats?.events,stats?.telemetry?.entries].find(Array.isArray) as any[]|undefined;
  if(stats.chainStats&&Object.keys(stats.chainStats).length)return true;
  if(Array.isArray(entries)&&entries.length>0)return true;
  const counts=stats?.hitCounts||stats?.hits||stats?.hitSummary||{};
  if(Object.values(counts).some(value=>Number(value||0)>0))return true;
  if(Array.isArray(stats?.positionStats)&&stats.positionStats.length>0)return true;
  if(Array.isArray(stats?.visitScores)&&stats.visitScores.length>0)return true;
  return Number(stats?.bestVisit||stats?.bestVolley||0)>0||Number(stats?.avgVisit||stats?.averageVisit||0)>0;
 },[]);

 const openFullStats=React.useCallback((data:ChallengeLeaderboardDetail)=>{
  const stats:any=(data?.stats&&typeof data.stats==='object')?data.stats:{};
  const rawEntries=[stats?.entries,stats?.dartLog,stats?.log,stats?.events,stats?.telemetry?.entries].find(Array.isArray) as any[]|undefined;
  const hitCounts=stats?.hitCounts||stats?.hits||stats?.hitSummary||{};
  const pid=String(data.userId||'online-player');
  const entries=(Array.isArray(rawEntries)?rawEntries:[])
   .filter((entry:any)=>entry&&['S','D','T','25','50','MISS'].includes(String(entry?.hit||'').toUpperCase()))
   .map((entry:any)=>({hit:String(entry.hit).toUpperCase(),pid,segment:Number(entry.segment)||null,bonusTarget:Number(entry.bonusTarget)||undefined,choice:entry.choice,zone:entry.zone||({S:'G',D:'D',T:'T','25':'BULL','50':'DBULL',MISS:'MISS'} as Record<string,string>)[String(entry.hit).toUpperCase()]}));
  const player={
   id:pid,
   userId:pid,
   name:data.displayName||'Joueur',
   displayName:data.displayName||'Joueur',
   avatarDataUrl:data.avatarUrl||null,
   score:data.score,
   points:data.score,
   darts:data.darts,
   dartsThrown:data.darts,
   bestStreak:data.bestStreak,
   successRate:data.accuracy,
   bestVisit:Number(stats?.bestVisit||stats?.bestVolley||0),
   avgVisit:Number(stats?.avgVisit||stats?.averageVisit||0),
   hitSummary:{
    S:Number(hitCounts?.S||hitCounts?.single||0),
    D:Number(hitCounts?.D||hitCounts?.double||0),
    T:Number(hitCounts?.T||hitCounts?.triple||0),
    SBull:Number(hitCounts?.['25']||hitCounts?.SBull||0),
    DBull:Number(hitCounts?.['50']||hitCounts?.DBull||0),
    MISS:Number(hitCounts?.MISS||hitCounts?.miss||0),
    darts:data.darts,
   },
   positionStats:Array.isArray(stats?.positionStats)?stats.positionStats:[],
   visitScores:Array.isArray(stats?.visitScores)?stats.visitScores:[],
   cumulativeScores:Array.isArray(stats?.cumulativeScores)?stats.cumulativeScores:[],
  };
  const exerciseConfig=(stats?.exerciseConfig&&typeof stats.exerciseConfig==='object')?stats.exerciseConfig:{};
  const config={
   ...exerciseConfig,
   target:(exerciseConfig?.target||data.target) as any,
   visits:Number(exerciseConfig?.visits||data.visits),
   rule:(exerciseConfig?.rule||data.rule) as any,
   playerIds:exerciseConfig?.exerciseType==='arcade'?[pid]:[],teamIds:[],participantMode:'players',participantSource:'direct',configMode:'complete',matchMode:'solo',
  };
  const summary={
   title:'CHALLENGE',kind:'challenge',mode:'challenge',status:'finished',finished:true,winnerId:null,
   scoreLine:`${data.displayName} ${data.score}`,
   finalScores:{[pid]:data.score},rankings:[{...player,rank:1}],perPlayer:[{...player,rank:1}],
   target:config.target,leaderboardTarget:data.target,objective:exerciseTitle(config as any),rule:config.rule,visits:config.visits,
  };
  const rec={
   id:data.matchId||`online-${pid}-${data.target}-${data.visits}`,
   matchId:data.matchId||`online-${pid}-${data.target}-${data.visits}`,
   kind:'challenge',mode:'challenge',sport:'darts',status:'finished',finishedAt:data.updatedAt||Date.now(),
   players:[player],summary,
   payload:{kind:'challenge',mode:'challenge',sport:'darts',status:'finished',config,state:{log:entries,entries,...(exerciseConfig?.catalogChallengeId==='dont-break-the-chain'?{chainEnded:true}:{})},entries,players:[player],finalPlayers:[player],summary},
  };
  go('challenge_play',{
   historyStatsOnly:true,
   onlineStatsOnly:true,
   onlineStatsOverride:{
    ...data,
    stats:{
     ...stats,
     entries,
     hitCounts,
    },
   },
   initialDetailTab:'global',
   returnTab:'challenge_leaderboard',
   returnParams:{from:params?.from||'online',prefilter:true,target,rule,visits,...format},
   rec,
  });
  return true;
 },[go,params?.from,target,rule,visits,format]);

 const openDetail=async(row:ChallengeLeaderboardRow)=>{
  if(period!=='all'){setPeriodDetail(row);return;}
  const requestId=++detailRequest.current;
  setDetailLoading(true);setError('');setChainJournalPage(0);
  try{
   // P0 V11 — ONLINE = ONLINE. Ce clic ne doit JAMAIS ouvrir IndexedDB/History.
   // Le précédent fallback History.get(matchId) faisait remonter un gros record
   // IndexedDB sur le thread principal (IDBRequest.onsuccess) et provoquait des
   // Long Animation Frames de 1,8–4,5 s sur le téléphone chargé en historique.
   const fetched=await fetchChallengeLeaderboardDetail(objective,row.userId,scope==='team'?{type:'team',teamKey}:{type:'public'});
   if(requestId!==detailRequest.current)return;
   if(!fetched){
    setError('Le détail de cette ancienne performance n’est pas disponible côté Online.');
    return;
   }

   // Aucun secours local automatique : si une ancienne ligne n’a jamais envoyé
   // ses statistiques détaillées au backend, mieux vaut l’indiquer clairement
   // que bloquer toute l’application pour relire un payload History massif.
   if(!hasMeaningfulStats(fetched)){
    setError('Cette ancienne performance ne possède pas de statistiques détaillées côté Online. Le classement reste valide et l’application n’affichera plus de faux zéros ; aucune lecture lourde de l’historique local n’est lancée.');
    return;
   }

   if(parseChainOnlineTarget(fetched.target)||parseFishConfigKey(fetched.target)){setDetail(fetched);return;}
   openFullStats(fetched);
  }catch(e:any){
   if(requestId===detailRequest.current)setError(String(e?.message||'Détail indisponible.'));
  }finally{
   if(requestId===detailRequest.current)setDetailLoading(false);
  }
 };
 const stats:any=detail?.stats||{};
 const hitCounts=stats?.hitCounts||{};
 const positionStats=Array.isArray(stats?.positionStats)?stats.positionStats:[];
 const visitScores=Array.isArray(stats?.visitScores)?stats.visitScores:[];
 const detailFish=detail?parseFishConfigKey(detail.target):null;
 const detailChain=detail?parseChainOnlineTarget(detail.target):null;
 const openActivity=(event:ChallengeActivityEvent)=>{
  setFormat({setMode:event.set_mode||null,setTarget:event.set_target||null,legMode:event.leg_mode||null,legTarget:event.leg_target||null});setTarget(event.target);setRule(event.rule);setVisits(event.visits);setScope('public');setPeriod('all');setCountry('');setRankPage(0);setCompare([]);setRecordAction(null);setPeriodDetail(null);setActivityOpen(false);setDuelsOpen(false);setCatalogOpen(false);
 };
 const activeOnlineTab=contextOpen?'multi':activityOpen?'activity':duelsOpen?'duels':catalogOpen?'catalog':'rank';
 const selectOnlineTab=(tab:'catalog'|'rank'|'activity'|'duels'|'multi')=>{detailRequest.current++;setDetailLoading(false);setDetail(null);setContextOpen(tab==='multi');if(tab==='multi')setContextSection('rooms');setFocusDuel('');setActivityOpen(tab==='activity');setDuelsOpen(tab==='duels');setCatalogOpen(tab==='catalog'||tab==='multi');setFiltersOpen(false);setRecordAction(null);setPeriodDetail(null);setDuelStatus('');};
 const unit=replayRules?.unit||(arcadeOnlineMin(target)?'FL.':chainSelection?ct('MAILLONS'):'PTS');
 const toggleCompare=(row:ChallengeLeaderboardRow)=>setCompare(old=>old.some(x=>x.userId===row.userId)?old.filter(x=>x.userId!==row.userId):[...old.slice(-1),row]);
 const detailChainStat=detailChain?stats.chainStats?.[detailChain.key]:null;
 const chainJournal=React.useMemo(()=>detailChain&&detail?chainDetailJournal(stats,detail.darts,detailChain.key):null,[detail]);
 const journalPageSize=30;
 const journalPageCount=Math.ceil((chainJournal?.length||0)/journalPageSize);

 return <div className="challenge-lb-page mss-online-p11" style={{background:theme.bg,color:theme.text}}>
  <div className="mss-online-chrome"><header className="challenge-lb-head">
   <BackDot onClick={()=>go(params?.from==='online'?'online':'challenge_config')} size={44} color="#35e9ff" glow="#35e9ff77"/>
   <div><small>CHALLENGE</small><h1>{contextOpen?'MATCHS ONLINE':activityOpen?'ACTIVITÉ ONLINE':duelsOpen?'MES DÉFIS':catalogOpen?'VITRINE ONLINE':'CLASSEMENTS ONLINE'}</h1></div>
   <button type="button" className="challenge-filter-button" disabled={duelsOpen||activityOpen||contextOpen||catalogOpen} onClick={()=>setFiltersOpen(true)} aria-label="Filtres"><FilterIcon/><span>FILTRES</span></button>
  </header>

  <nav className="mss-online-tabs mss-online-five-tabs" aria-label="Navigation Challenge Online">{(['catalog','rank','activity','duels','multi'] as const).map(tab=>{const label={catalog:'VITRINE',rank:'CLASSEMENTS',activity:'ACTIVITÉ',duels:'MES DÉFIS',multi:'MATCHS'}[tab];return <button key={tab} aria-label={label} aria-pressed={activeOnlineTab===tab} onClick={()=>selectOnlineTab(tab)}><OnlineNavIcon tab={tab}/>{tab==='duels'&&!!notifications.inbox?.unread&&<sup className="mss-online-unread">{notifications.inbox.unread>99?'99+':notifications.inbox.unread}</sup>}{tab==='multi'&&roomNotifications.unread>0&&<sup className="mss-online-unread">{roomNotifications.unread>99?'99+':roomNotifications.unread}</sup>}{activeOnlineTab===tab&&<span>{label}</span>}</button>})}</nav></div>
  {duelStatus&&<div className="challenge-lb-status" role="status">{duelStatus}</div>}
  {contextOpen?<ChallengeContextHub key={contextMode+contextSection+(accountUid||'anonymous')} initialMode={contextMode} initialSection={contextSection} initialSource={params?.contextLocal?'local':'room'} profiles={profiles} accountUid={accountUid} notifications={roomNotifications}/>:activityOpen?<ChallengeOnlineActivity targetLabel={targetLabel} onOpen={openActivity}/>:duelsOpen?<><ChallengeNotificationInbox {...notifications} targetLabel={targetLabel} onOpen={setFocusDuel}/><ChallengeOnlineDuels key={accountUid||'anonymous'} focusId={focusDuel} onCloseFocus={()=>setFocusDuel('')} onChanged={notifications.refresh} onPlay={(key,id,benchmark)=>void startReplay(key,id,benchmark)}/></>:catalogOpen?<main className="challenge-lb-card"><div className="challenge-lb-title"><div><b>CATALOGUE MONDIAL</b><small>Une catégorie par règlement · performances publiées</small></div><button type="button" aria-label="Actualiser le catalogue" onClick={()=>setCatalogRevision(n=>n+1)}>↻</button></div>
   <OnlineReplayImport onOpen={openShared}/><div className="mss-online-directory"><label>RECHERCHER UN CHALLENGE<input value={directorySearch} onChange={e=>{setDirectorySearch(e.target.value);setDirectoryPage(0)}} placeholder="Nom ou catégorie"/></label>{!directory.length&&<p className="mss-online-no-match">Aucun challenge correspondant.</p>}<div className="mss-online-directory-grid">{directory.slice(directoryPage*6,directoryPage*6+6).map(m=><button key={m.id} className={catalogMode===m.id?'active':''} onClick={()=>{const contextual=m.id.startsWith('arcade:')?m.id.slice(7):'';if(isContextMode(contextual)){openContext(contextual);return;}setCatalogMode(m.id);setCatalogPage(0)}}><span>{m.icon}</span><b>{m.title}</b><small>{m.family}</small></button>)}</div><div className="mss-online-pager"><button aria-label="Page précédente des challenges" disabled={!directoryPage} onClick={()=>setDirectoryPage(p=>p-1)}>‹</button><small>{directory.length} challenges · {directoryPage+1}/{Math.max(1,Math.ceil(directory.length/6))}</small><button aria-label="Page suivante des challenges" disabled={(directoryPage+1)*6>=directory.length} onClick={()=>setDirectoryPage(p=>p+1)}>›</button></div></div><div className="mss-online-catalog-selection"><b>{catalogMode==='all'?'TOUS LES CHALLENGES':CHALLENGE_MODE_OPTIONS.find(m=>m.id===catalogMode)?.title||catalogMode}</b>{catalogMode!=='all'&&<button type="button" onClick={()=>{setCatalogMode('all');setCatalogPage(0)}}>TOUS</button>}</div>
   {catalogStatus&&<p role="status" className="mss-online-no-match">{catalogStatus}</p>}
   {!catalogStatus&&!catalog.length&&<p className="challenge-lb-empty">Aucune performance publiée pour ce filtre.</p>}
   <div className="challenge-lb-list">{catalog.map(c=>{const cfg=parseArcadeOnlineKey(c.target);return <button type="button" key={c.objective_key} className="mss-online-config-row" onClick={()=>{const parts=String(c.objective_key).split(':');setFormat({setMode:parts[5]||null,setTarget:Number(parts[6])||null,legMode:parts[7]||null,legTarget:Number(parts[8])||null});setTarget(c.target);setRule(c.rule);setVisits(c.visits);setScope('public');setPeriod('all');setCatalogOpen(false)}}><b>{targetLabel(c.target)}</b><b>{Number(c.participants)>0?`${arcadeOnlineMin(c.target)?c.min_score:c.max_score} ${onlineReplayRules(c.target)?.unit||'PTS'}`:'SANS RECORD'}</b><small style={{overflowWrap:'anywhere'}}>{cfg?arcadeOnlineConfigLabel(cfg):parseLegacyOnlineKey(c.target)?legacyOnlineLabel(parseLegacyOnlineKey(c.target)!):impactConfigFromKey(c.target)?(onlineReplayRules(c.target)?.label||'3 phases'):`${c.visits} · ${ruleLabel(c.rule)} · ${c.target}`}</small><small>{c.participants} joueur(s) · {c.attempts} essais{c.shared?' · PARTAGÉ':''}</small></button>})}</div>
   <div className="mss-online-pager"><button aria-label="Page précédente" disabled={catalogPage===0} onClick={()=>setCatalogPage(p=>p-1)}>‹</button><small>Page {catalogPage+1}</small><button aria-label="Page suivante" disabled={!catalogMore} onClick={()=>setCatalogPage(p=>p+1)}>›</button></div>
   {!catalogMode.startsWith('arcade:')&&catalogMode!=='all'&&(()=>{const type=catalogMode as any;const visits=type==='clock'?20:type==='half-it'?9:type==='sequence'?5:type==='jdc'?19:type==='doubles8'?25:20;const key=legacyOnlineKey({exerciseType:type,target:'20',rule:'all',visits});return key?<button className="mss-online-standard" onClick={()=>openShared(key)}>CLASSEMENT STANDARD · VALIDÉ</button>:null})()}
   {catalogMode==='arcade:fish-the-fish'&&<button className="mss-online-standard" onClick={()=>{selectFish({fishDarts:21,fishMinutes:10,fishAttempts:0});setCatalogOpen(false)}}>CLASSEMENT STANDARD</button>}
   {catalogMode==='arcade:dont-break-the-chain'&&<button className="mss-online-standard" onClick={()=>{selectChain(defaultChain);setCatalogOpen(false)}}>CLASSEMENT STANDARD</button>}
   {catalogMode.startsWith('arcade:')&&arcadeOnlineEligible(catalogMode.slice(7))&&<button className="mss-online-standard" onClick={()=>{const c=arcadeOnlineObjective({catalogChallengeId:catalogMode.slice(7) as any});setTarget(c.target);setRule(c.rule);setVisits(c.visits);setScope('public');setPeriod('all');setCatalogOpen(false)}}>CLASSEMENT STANDARD</button>}
   {catalogMode==='arcade:triple-impact'&&<div className="filter-choice-grid">{(['doubles','classic','triples'] as const).map(v=><button key={v} onClick={()=>{setTarget(impactKey(v));setRule('arcade');setVisits(1);setScope('public');setCatalogOpen(false)}}>TRIPLE IMPACT · {impactName(v)}</button>)}</div>}
   {catalogMode.startsWith('arcade:')&&!arcadeOnlineEligible(catalogMode.slice(7))&&!['arcade:triple-impact','arcade:fish-the-fish','arcade:dont-break-the-chain'].includes(catalogMode)&&<button className="mss-online-standard" onClick={()=>{const m=catalogMode.slice(7);if(isContextMode(m))openContext(m)}}>MATCHS ONLINE · RÉSULTATS ET SALLES</button>}
  </main>:<>
  <div className="challenge-lb-kpis">
   <button type="button" className="challenge-kpi-block" onClick={cycleTarget} aria-label="Changer la cible"><span className="challenge-kpi-icon"><TargetIcon/></span><span className="challenge-kpi-label">CIBLE</span><i className="challenge-kpi-sep"/><b className="challenge-kpi-value">{targetLabel(target)}</b></button>
   <button type="button" className="challenge-kpi-block" onClick={cycleVisits} aria-label="Changer le nombre de tours"><span className="challenge-kpi-icon"><TurnsIcon/></span><span className="challenge-kpi-label">TOURS</span><i className="challenge-kpi-sep"/><b className="challenge-kpi-value">{fishSelection?`${fishDarts(fishSelection)} FL. / ${fishMinutes(fishSelection)||'LIBRE'} MIN`:chainSelection?localizedChainFormat(chainLang,chainSelection.config):visits}</b></button>
   <button type="button" className="challenge-kpi-block" onClick={cycleRule} aria-label="Changer les impacts autorisés"><span className="challenge-kpi-icon"><RuleIcon/></span><span className="challenge-kpi-label">IMPACTS</span><i className="challenge-kpi-sep"/><b className="challenge-kpi-value">{fishSelection?'DOUBLE OUT':ruleLabel(rule)}</b></button>
   <button type="button" className="challenge-kpi-block" onClick={cycleScope} aria-label="Changer le scope du classement"><span className="challenge-kpi-icon"><ScopeIcon/></span><span className="challenge-kpi-label">CLASSEMENT</span><i className="challenge-kpi-sep"/><b className="challenge-kpi-value">{scope==='team'?(selectedTeam?.name||'ÉQUIPE OFFICIELLE'):'PUBLIC'}</b></button>
  </div>
  {scope==='team'&&<div className="challenge-official-note">✓ OFFICIEL · classement réservé aux membres réellement affectés à cette équipe dans une Organisation MSS.</div>}
  {error&&<div className="challenge-lb-status error">{error}</div>}

  <main className="challenge-lb-card">
   <div className="challenge-lb-title"><div><b>MEILLEURS SCORES</b><small>Une seule ligne par joueur : sa meilleure performance pour cette configuration exacte.</small></div><button type="button" onClick={()=>void (async()=>{await syncChallengeAccountIdentity(profiles).catch(()=>undefined);await Promise.all([refreshTeams(),refresh()])})()}>↻</button></div>
   {scope==='public'&&replayRules&&<OnlineReplayActions target={target} onPlay={()=>void startReplay(target)}/>}<div className="mss-online-periods" role="group" aria-label="Période du classement">{(['all','week','month','year'] as const).map(value=><button type="button" key={value} aria-pressed={period===value} onClick={()=>{if(value===period)return;setRows([]);setPersonal(null);setParticipants(null);setRankMore(false);setLoading(true);setError('');setPeriod(value);setRankPage(0);setCountry('');setCountries([]);setCompare([]);setRecordAction(null);setPeriodDetail(null)}}>{PERIOD_LABELS[value]}</button>)}</div>{period!=='all'&&<small className="mss-online-period-note">Publications de la période civile (UTC), enregistrées depuis P4.</small>}<div className="mss-online-controls"><label>ZONE <select value={country} onChange={e=>{setCountry(e.target.value);setRankPage(0);setCompare([]);setRecordAction(null)}}><option value="">MONDE</option>{countries.map(c=><option key={c} value={c}>{onlineFlag(c)} {c}</option>)}</select></label><small>{participants===null?'':`${participants} participants`}</small></div>
   {!loading&&rankPage===0&&rows.length>0&&<ChallengeOnlinePodium rows={rows.slice(0,3)} unit={unit} onSelect={row=>void openDetail(row)}/>}
   {!loading&&personal&&<div className="mss-online-personal"><span>{period==='all'?'MON RECORD':'MON MEILLEUR SCORE'} · #{personal.rank}</span><b>{personal.score} {unit}</b><button onClick={()=>toggleCompare(personal)}>Comparer</button></div>}
   {!loading&&compare.length>0&&<ChallengeOnlineCompare rows={compare} unit={unit} onClear={()=>setCompare([])}/>}
   {loading?<div className="challenge-lb-empty">CHARGEMENT…</div>:rows.length===0?<div className="challenge-lb-empty">{error?'Résultats indisponibles.':'Aucun score pour cette configuration.'}</div>:<div className="challenge-lb-list">{rows.map(row=><div className={`mss-online-row-wrap${scope==='public'&&replayRules?' has-record-action':''}`} key={row.userId}><button type="button" className="challenge-lb-row" onClick={()=>void openDetail(row)}>
    <strong>#{row.rank}</strong><span className="challenge-lb-player">{row.avatarUrl?<img src={row.avatarUrl} alt=""/>:<i>{String(row.displayName||'?').slice(0,1).toUpperCase()}</i>}<span><b>{onlineFlag(row.countryCode)} {row.displayName}</b><small>{row.playedCount} partie{row.playedCount>1?'s':''} · meilleur résultat</small></span></span><em>{row.score}<small>{unit}</small></em><span className="challenge-lb-meta">{row.accuracy.toFixed(1)}% · {row.tieBreakPoints!=null?`départage ${row.tieBreakPoints} · `:""}suite {row.bestStreak} · {row.darts} fl.{period!=='all'&&<OnlineVerifiedLabel verified={row.verified===true}/>}</span><span className="challenge-lb-detail">{period==='all'?'STATS':'RÉSUMÉ'} ›</span>
   </button><button type="button" className="mss-online-compare-button" aria-label={`Comparer ${row.displayName}`} aria-pressed={compare.some(x=>x.userId===row.userId)} onClick={()=>toggleCompare(row)}>⇄</button>{scope==='public'&&replayRules&&<button type="button" className="mss-online-compare-button mss-online-record-button" title="Jouer ou défier" aria-label={`Actions du record de ${row.displayName}`} onClick={()=>{setRecordAction(row);setDuelStatus('')}}>⚔</button>}</div>)}</div>}
   <div className="mss-online-pager"><button aria-label="Page précédente du classement" disabled={loading||rankPage===0} onClick={()=>setRankPage(p=>p-1)}>‹</button><small>Page {rankPage+1}</small><button aria-label="Page suivante du classement" disabled={loading||!rankMore} onClick={()=>setRankPage(p=>p+1)}>›</button></div>
  </main>

  </>}
  {recordAction&&replayRules&&scope==='public'&&<div className="challenge-filter-overlay" onClick={()=>!actionBusy&&setRecordAction(null)}><div className="challenge-filter-modal mss-online-record-modal" role="dialog" aria-modal="true" aria-label="Actions du record" onClick={e=>e.stopPropagation()}><header><div className="filter-title-icon"><TargetIcon/></div><div><b>{onlineFlag(recordAction.countryCode)} {recordAction.displayName}</b><small>{targetLabel(target)} · {replayRules.label}</small></div><button disabled={actionBusy} aria-label="Fermer" onClick={()=>setRecordAction(null)}>×</button></header><section><div className="mss-online-record-score"><small>{period==='all'?'RECORD PUBLIC':PERIOD_LABELS[period]} · #{recordAction.rank}</small><strong>{recordAction.score} {unit}</strong></div><div className="mss-online-actions"><button disabled={actionBusy} onClick={()=>void startReplay(target,undefined,{displayName:recordAction.displayName,score:recordAction.score,accuracy:recordAction.accuracy,bestStreak:recordAction.bestStreak,darts:recordAction.darts,tieBreakPoints:recordAction.tieBreakPoints})}>▶ BATTRE CE RECORD</button>{period==='all'&&(accountUid||personal?.userId)!==recordAction.userId&&<button disabled={actionBusy} onClick={()=>void invite(recordAction)}>⚔ DÉFIER CE JOUEUR</button>}</div><small>{period==='all'?"Rejouer les règles à l'identique, ou envoyer votre propre record comme défi.":"Rejouer le règlement exact pour battre ce score de période."}</small>{duelStatus&&<p role="status">{duelStatus}</p>}</section></div></div>}
  {periodDetail&&!activityOpen&&!duelsOpen&&!catalogOpen&&<ChallengePeriodDetail row={periodDetail} unit={unit} periodLabel={PERIOD_LABELS[period]} onClose={()=>setPeriodDetail(null)} onCompare={()=>{toggleCompare(periodDetail);setPeriodDetail(null)}}/>}
  {filtersOpen&&!duelsOpen&&!activityOpen&&<div className="challenge-filter-overlay" onClick={()=>setFiltersOpen(false)}><div className="challenge-filter-modal" onClick={e=>e.stopPropagation()}>
   <header><div className="filter-title-icon"><FilterIcon/></div><div><b>FILTRES DU CLASSEMENT</b><small>Seules les performances strictement comparables sont regroupées.</small></div><button onClick={()=>setFiltersOpen(false)}>×</button></header>
   <section><h3>CLASSEMENT</h3><div className="filter-choice-grid scope"><button className={scope==='public'?'on':''} onClick={()=>setScope('public')}>🌍 PUBLIC</button><button className={scope==='team'?'on':''} disabled={isReplayOnlineTarget(target)||!!chainSelection||!!fishSelection||!teams.length} onClick={()=>setScope('team')}>🛡️ ÉQUIPE OFFICIELLE</button></div>{chainSelection&&<small>Les records de chaîne ONLINE sont publics. Les ligues et tournois conservent leurs propres classements.</small>}</section>
   {scope==='team'&&<section><h3>ÉQUIPE OFFICIELLE</h3>{teams.length?<div className="filter-choice-grid teams">{teams.map(team=><button key={team.key} className={teamKey===team.key?'on':''} onClick={()=>setTeamKey(team.key)}><span>✓ OFFICIEL</span><b>{team.name}</b><small>{team.organizationName||'Organisation MSS'}</small></button>)}</div>:<p>Aucune équipe officielle : il faut être membre actif d’une Organisation MSS et être affecté à une de ses équipes Darts.</p>}</section>}
   <section><h3>MODE</h3><div className="filter-choice-grid"><button className={!chainSelection&&!fishSelection?'on':''} onClick={()=>{setTarget('20');setRule('all');setVisits(20)}}>CHALLENGE CLASSIQUE</button><button className={chainSelection?'on':''} onClick={()=>selectChain(chainSelection?.config||defaultChain,chainSelection?.key)}>{ct('NE BRISE PAS LA CHAÎNE !')}</button><button className={fishSelection?'on':''} onClick={()=>selectFish(fishSelection||{})}>FISH THE FISH</button></div></section>
   {isReplayOnlineTarget(target)?<section><b>{targetLabel(target)}</b><p>Règlement fixe. Choisissez une autre configuration dans la vitrine.</p><button onClick={()=>{setFiltersOpen(false);setCatalogOpen(true)}}>VITRINE ONLINE</button></section>:fishSelection?<section className="chain-online-filters"><h3>170 DOUBLE OUT</h3><label>FLÉCHETTES PAR ESSAI<select value={fishDarts(fishSelection)} onChange={e=>selectFish({...fishSelection,fishDarts:Number(e.target.value)})}>{[9,12,15,18,21].map(n=><option key={n}>{n}</option>)}</select></label><label>MINUTES PAR JOUEUR<select value={fishMinutes(fishSelection)} onChange={e=>selectFish({...fishSelection,fishMinutes:Number(e.target.value)})}>{[0,5,10,15,20].map(n=><option key={n} value={n}>{n||'LIBRE'}</option>)}</select></label><label>ESSAIS (0 = LIBRE)<input type="number" min={0} max={100} key={target} defaultValue={fishAttempts(fishSelection)} onBlur={e=>selectFish({...fishSelection,fishAttempts:Number(e.target.value)})}/></label></section>:chainSelection?<section className="chain-online-filters"><h3>CONFIGURATION DE LA CHAÎNE</h3>
    <label>VARIANTE<select value={chainSelection.config.chainVariant} onChange={e=>selectChain({...chainSelection.config,chainVariant:e.target.value as ChainVariant,chainFormat:e.target.value==='hybrid'&&chainSelection.config.chainFormat==='single'?'rounds':chainSelection.config.chainFormat})}>{CHAIN_VARIANTS.map(([v,label])=><option key={v} value={v}>{ct(label)}</option>)}</select></label>
    {chainSelection.config.chainVariant?.endsWith('-fixed')&&<label>SECTEUR<select value={chainSelection.config.catalogLine} onChange={e=>selectChain({...chainSelection.config,catalogLine:Number(e.target.value)})}>{Array.from({length:20},(_,i)=><option key={i+1}>{i+1}</option>)}</select></label>}
    {chainSelection.config.chainVariant==='hybrid'&&<label>CHAÎNE MESURÉE<select value={chainSelection.key} onChange={e=>selectChain(chainSelection.config,e.target.value)}>{CHAIN_KEYS.map(k=><option key={k} value={k}>{ct(chainLabel(k))}</option>)}</select></label>}
    <label>FORMAT<select value={chainSelection.config.chainFormat} onChange={e=>selectChain({...chainSelection.config,chainFormat:e.target.value as ChainFormat},chainSelection.key)}><option value="rounds">NOMBRE DE FLÉCHETTES</option><option value="free">RECORD LIBRE</option><option value="goal">OBJECTIF</option>{chainSelection.config.chainVariant!=='hybrid'&&<option value="single">CHAÎNE UNIQUE</option>}</select></label>
    {(chainSelection.config.chainFormat==='rounds'||chainSelection.config.chainFormat==='goal')&&<label>{chainSelection.config.chainFormat==='rounds'?'FLÉCHETTES':'MAILLONS'}<input type="number" min="1" max="100000" key={target} defaultValue={chainSelection.config.chainFormat==='rounds'?chainSelection.config.chainDarts:chainSelection.config.chainGoal} onBlur={e=>{const n=Math.max(1,Math.min(100000,Math.round(Number(e.target.value)||1)));selectChain({...chainSelection.config,...(chainSelection.config.chainFormat==='rounds'?{chainDarts:n}:{chainGoal:n})},chainSelection.key)}}/></label>}
   </section>:<>
   <section><h3>🎯 CIBLE</h3><div className="filter-choice-grid compact">{targetOptions.map(v=><button className={target===v?'on':''} key={v} onClick={()=>setTarget(v)}>{targetLabel(v)}</button>)}</div></section>
   <section><h3>🔁 TOURS</h3><div className="filter-choice-grid compact">{visitOptions.map(v=><button className={visits===v?'on':''} key={v} onClick={()=>setVisits(v)}>{v}</button>)}</div></section>
   <section><h3>✦ IMPACTS AUTORISÉS</h3><div className="filter-choice-grid compact">{Array.from(new Set([rule,...RULES])).map(v=><button className={rule===v?'on':''} key={v} onClick={()=>setRule(v)}>{ruleLabel(v)}</button>)}</div></section>
   </>}
   <footer><button onClick={()=>{setFiltersOpen(false);}}>APPLIQUER</button></footer>
  </div></div>}

  {(detail||detailLoading)&&<div className="challenge-detail-overlay" onClick={()=>!detailLoading&&setDetail(null)}><div className="challenge-detail-modal" onClick={e=>e.stopPropagation()}>
   {detailLoading?<div className="challenge-lb-empty">CHARGEMENT DES STATS…</div>:detail&&<><header><div className="challenge-detail-avatar">{detail.avatarUrl?<img src={detail.avatarUrl} alt=""/>:<span>{detail.displayName.slice(0,1).toUpperCase()}</span>}</div><div><small>MEILLEURE PERFORMANCE ONLINE</small><b>{detail.displayName}</b><em>🎯 {targetLabel(detail.target)} · 🔁 {detail.visits} tours · ✦ {ruleLabel(detail.rule)}</em></div><strong>{detail.score}<small>{arcadeOnlineMin(detail.target)?'FL.':detailChain?'MAILLONS':'PTS'}</small></strong><button onClick={()=>setDetail(null)}>×</button></header>
    {detailFish?<><div className="challenge-detail-kpis"><div><span>MEILLEUR FINISH</span><b>{stats.fishStats?.bestDarts??'—'} FL.</b></div><div><span>FINISHES</span><b>{stats.fishStats?.finishes??0}/{stats.fishStats?.attempts?.length??0}</b></div><div><span>FLÉCHETTES</span><b>{detail.darts}</b></div><div><span>MOYENNE FINISH</span><b>{stats.fishStats?.meanFinishDarts?.toFixed(1)??'—'}</b></div></div><section><h3>TENTATIVES</h3><div className="challenge-detail-visits">{(stats.fishStats?.attempts||[]).map((a:any,i:number)=><span key={i}><small>{i+1} · {a.darts} FL.</small><b>{a.finished?a.points:'ÉCHEC'}</b></span>)}</div></section></>:detailChain?<><div className="challenge-detail-kpis"><div><span>RECORD</span><b>{detailChainStat?.best??detail.score}</b></div><div><span>RÉUSSITE</span><b>{detail.accuracy.toFixed(1)}%</b></div><div><span>FLÉCHETTES</span><b>{detail.darts}</b></div><div><span>RUPTURES</span><b>{detailChainStat?.breaks??'—'}</b></div><div><span>LONGUEUR MOYENNE</span><b>{detailChainStat?Number(detailChainStat.mean||0).toFixed(1):'—'}</b></div></div><section><h3>DISTRIBUTION DES CHAÎNES</h3><div className="challenge-detail-visits">{Object.entries(detailChainStat?.distribution||{}).map(([length,count])=><span key={length}><small>{length} MAILLONS</small><b>{String(count)}</b></span>)}</div></section>{chainJournal?<section><h3>JOURNAL DES IMPACTS · {ct(chainLabel(detailChain.key))}</h3><div className="chain-journal-grid">{chainJournal.slice(chainJournalPage*journalPageSize,(chainJournalPage+1)*journalPageSize).map((hit,i)=><div key={i} data-success={hit.success}><small>#{chainJournalPage*journalPageSize+i+1}</small><b>{hit.label}</b><small>{hit.success?`${hit.current} ✓`:'×'}</small></div>)}</div><div className="chain-journal-nav"><button disabled={chainJournalPage===0} onClick={()=>setChainJournalPage(v=>v-1)}>‹</button><span>{chainJournalPage+1} / {journalPageCount}</span><button disabled={chainJournalPage+1>=journalPageCount} onClick={()=>setChainJournalPage(v=>v+1)}>›</button></div></section>:<p className="chain-journal-note">Journal non disponible pour cette ancienne performance. Les records enregistrés restent valides.</p>}</>:<>
    <div className="challenge-detail-kpis"><div><span>PRÉCISION</span><b>{detail.accuracy.toFixed(1)}%</b></div><div><span>SUITE MAX</span><b>{detail.bestStreak}</b></div><div><span>FLÉCHETTES</span><b>{detail.darts}</b></div><div><span>BEST VOLÉE</span><b>{Number(stats?.bestVisit||0)}</b></div><div><span>MOY. / VOLÉE</span><b>{Number(stats?.avgVisit||0).toFixed(1)}</b></div></div>
    <section><h3>IMPACTS</h3><div className="challenge-detail-hits">{['S','D','T','25','50','MISS'].map(k=><span key={k}><small>{k}</small><b>{Number(hitCounts?.[k]||0)}</b></span>)}</div></section>
    {positionStats.length>0&&<section><h3>PRÉCISION PAR FLÉCHETTE</h3><div className="challenge-detail-positions">{positionStats.map((p:any,i:number)=><div key={i}><span>FLÉCHETTE {Number(p?.position||i+1)}</span><b>{Number(p?.accuracy||0).toFixed(1)}%</b><small>{Number(p?.successful||0)}/{Number(p?.attempts||0)} touches</small></div>)}</div></section>}
    {visitScores.length>0&&<section><h3>VOLÉES</h3><div className="challenge-detail-visits">{visitScores.map((v:any,i:number)=><span key={i}><small>#{i+1}</small><b>{Number(v||0)}</b></span>)}</div></section>}
   </>}
   </>}
  </div></div>}
  <style>{css}</style>
 </div>;
}

const css=`
.chain-journal-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}.chain-journal-grid>div{display:grid;grid-template-columns:1fr 1fr 1fr;align-items:center;gap:3px;border:1px solid #39495a;border-radius:7px;padding:6px;text-align:center;background:#101722}.chain-journal-grid>div[data-success=true]{border-color:#36955b}.chain-journal-grid>div[data-success=false]{border-color:#ac6839}.chain-journal-grid small{font-size:9px;color:#a9b7c7}.chain-journal-grid b{font-size:12px}.chain-journal-nav{display:flex;justify-content:center;align-items:center;gap:12px;padding:6px}.chain-journal-nav button{border:1px solid #43546a;background:#101722;color:white;border-radius:8px;min-width:36px;min-height:32px}.chain-journal-nav button:disabled{opacity:.35}.chain-journal-note{font-size:11px;color:#a9b7c7;padding:8px}

.chain-online-filters label{display:grid;gap:4px;margin:8px 0;font-size:10px;color:#c3cfdd}.chain-online-filters select,.chain-online-filters input{width:100%;box-sizing:border-box;border:1px solid #34455a;border-radius:8px;background:#0a131f;color:white;padding:8px;font:inherit}

.challenge-lb-page{min-height:100dvh;padding:max(10px,env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) max(16px,env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left));background:#03060a;overflow:auto}.challenge-lb-head{width:min(1120px,100%);margin:0 auto;display:grid;grid-template-columns:54px minmax(0,1fr) 84px;align-items:center;gap:10px;padding:9px 10px;border:1px solid #29394c;border-radius:17px;background:linear-gradient(180deg,#0d1622,#060a10)}.challenge-lb-head>div{text-align:center;min-width:0}.challenge-lb-head small{display:block;font-size:8px;color:#ff5960;font-weight:1000;letter-spacing:1px}.challenge-lb-head h1{margin:2px 0 0;font-size:clamp(17px,4vw,28px);letter-spacing:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.challenge-filter-button{height:48px;border:1px solid #41536a;border-radius:13px;background:#09131e;color:#dce6f2;display:grid;place-items:center;gap:1px}.challenge-filter-button svg,.filter-title-icon svg,.challenge-kpi-icon svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.7}.challenge-filter-button span{font-size:7px;font-weight:1000;letter-spacing:.7px}.challenge-lb-kpis{width:min(1120px,100%);margin:8px auto 0;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px}.challenge-kpi-block{min-height:60px;border:1px solid #6b242b;border-radius:14px;background:linear-gradient(180deg,#3a0e14,#13080b);box-shadow:inset 0 0 14px #0008,0 8px 18px #0006;color:#fff;display:grid;grid-template-columns:32px auto 1px minmax(0,1fr);align-items:center;gap:9px;padding:8px 11px;text-align:left}.challenge-kpi-block:hover{filter:brightness(1.06)}.challenge-kpi-icon{width:32px;height:32px;border-radius:10px;border:1px solid #ff616966;background:#1a0c10;color:#ff5d64;display:grid;place-items:center}.challenge-kpi-label{font-size:8px;font-weight:1000;letter-spacing:.8px;color:#ffd4d6;white-space:nowrap}.challenge-kpi-sep{width:1px;height:28px;background:linear-gradient(180deg,transparent,#8a3940,transparent);display:block}.challenge-kpi-value{min-width:0;font-size:12px;line-height:1.15;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.challenge-official-note,.challenge-lb-status{width:min(1120px,100%);margin:7px auto 0;border:1px solid #225842;border-radius:10px;background:#071510;color:#7bf3ad;padding:7px 10px;font-size:9px;font-weight:900}.challenge-lb-status{border-color:#2a3c52;background:#08111b;color:#b7c6d7}.challenge-lb-status.error{border-color:#81313a;color:#ff7d85}.challenge-lb-card{width:min(1120px,100%);margin:8px auto 0;border:1px solid #2b3a4b;border-radius:17px;background:linear-gradient(180deg,#0b121c,#05080d);padding:10px}.challenge-lb-title{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:4px 4px 10px;border-bottom:1px solid #243244}.challenge-lb-title b{display:block;color:#ff5960;font-size:12px;letter-spacing:.8px}.challenge-lb-title small{display:block;margin-top:2px;color:#8f9fb1;font-size:8px}.challenge-lb-title button{width:36px;height:36px;border-radius:50%;border:1px solid #37e7ff66;background:#071722;color:#37e7ff;font-size:18px}.challenge-lb-list{display:grid;gap:5px;padding-top:8px}.challenge-lb-row{width:100%;min-height:58px;border:1px solid #243345;border-radius:11px;background:#07101a;color:#fff;display:grid;grid-template-columns:42px minmax(150px,1fr) 76px minmax(130px,.8fr) 58px;gap:8px;align-items:center;text-align:left;padding:6px 8px}.challenge-lb-row>strong{font-size:18px;color:#ffb433;text-align:center}.challenge-lb-player{display:grid;grid-template-columns:42px minmax(0,1fr);gap:8px;align-items:center;min-width:0}.challenge-lb-player>img,.challenge-lb-player>i{width:42px;height:42px;border-radius:50%;object-fit:cover;display:grid;place-items:center;background:#152132;font-style:normal;font-weight:1000}.challenge-lb-player span{min-width:0}.challenge-lb-player b,.challenge-lb-player small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.challenge-lb-player b{font-size:10px}.challenge-lb-player small{font-size:7px;color:#8797aa;margin-top:2px}.challenge-lb-row>em{font-style:normal;font-size:21px;color:#ff5960;font-weight:1000;text-align:right}.challenge-lb-row>em small{display:block;font-size:6px;color:#9facbb}.challenge-lb-meta{font-size:8px;color:#9baabc;white-space:normal}.challenge-lb-detail{font-size:8px;color:#37e7ff;font-weight:1000;text-align:right}.challenge-lb-empty{padding:30px;text-align:center;color:#91a0b2;font-weight:900;font-size:11px}.challenge-filter-overlay,.challenge-detail-overlay{position:fixed;inset:0;z-index:12040;background:#000d;backdrop-filter:blur(8px);display:grid;place-items:center;padding:12px}.challenge-filter-modal,.challenge-detail-modal{width:min(720px,96vw);max-height:90dvh;overflow:auto;border:1px solid #43546a;border-radius:18px;background:linear-gradient(180deg,#0e1723,#05080d);box-shadow:0 28px 80px #000;padding:12px}.challenge-filter-modal>header{display:grid;grid-template-columns:42px minmax(0,1fr) 36px;align-items:center;gap:9px;border-bottom:1px solid #273649;padding-bottom:9px}.filter-title-icon{width:40px;height:40px;border-radius:11px;border:1px solid #36eaff55;background:#071722;display:grid;place-items:center}.challenge-filter-modal header b{display:block;font-size:13px}.challenge-filter-modal header small{display:block;font-size:8px;color:#8e9bad;margin-top:2px}.challenge-filter-modal header>button,.challenge-detail-modal header>button{width:34px;height:34px;border-radius:50%;border:1px solid #506176;background:#0a121d;color:#fff;font-size:20px}.challenge-filter-modal section{margin-top:10px;padding:9px;border:1px solid #273648;border-radius:12px;background:#07101a}.challenge-filter-modal h3{margin:0 0 7px;font-size:9px;color:#ff5960;letter-spacing:.75px}.challenge-filter-modal p{margin:0;color:#9daabb;font-size:9px;line-height:1.4}.filter-choice-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px}.filter-choice-grid.compact{grid-template-columns:repeat(auto-fit,minmax(58px,1fr))}.filter-choice-grid.teams{grid-template-columns:repeat(auto-fit,minmax(180px,1fr))}.filter-choice-grid button{min-height:38px;border:1px solid #34455a;border-radius:9px;background:#0a131f;color:#c3cfdd;font-size:9px;font-weight:1000;padding:6px}.filter-choice-grid button.on{border-color:#ff4e56;background:linear-gradient(180deg,#4f1419,#16090c);color:#fff}.filter-choice-grid.teams button{text-align:left;display:flex;flex-direction:column;align-items:flex-start}.filter-choice-grid.teams span{font-size:6px;color:#66f0a0}.filter-choice-grid.teams b{font-size:9px;margin-top:2px}.filter-choice-grid.teams small{font-size:7px;color:#8f9daf}.challenge-filter-modal footer{position:sticky;bottom:0;padding-top:10px;background:linear-gradient(180deg,transparent,#05080d 28%)}.challenge-filter-modal footer button{width:100%;height:42px;border:1px solid #ff4e56;border-radius:11px;background:linear-gradient(180deg,#511319,#18090c);color:#fff;font-weight:1000}.challenge-detail-modal{width:min(760px,96vw)}.challenge-detail-modal>header{display:grid;grid-template-columns:56px minmax(0,1fr) auto 36px;gap:9px;align-items:center;border-bottom:1px solid #273649;padding-bottom:10px}.challenge-detail-avatar{width:54px;height:54px;border-radius:50%;overflow:hidden;display:grid;place-items:center;background:#152132;font-weight:1000}.challenge-detail-avatar img{width:100%;height:100%;object-fit:cover}.challenge-detail-modal header div:nth-child(2){min-width:0}.challenge-detail-modal header div:nth-child(2)>small,.challenge-detail-modal header div:nth-child(2)>b,.challenge-detail-modal header div:nth-child(2)>em{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.challenge-detail-modal header div:nth-child(2)>small{font-size:7px;color:#ff5960;font-weight:1000}.challenge-detail-modal header div:nth-child(2)>b{font-size:13px}.challenge-detail-modal header div:nth-child(2)>em{font-size:7px;color:#95a4b6;font-style:normal}.challenge-detail-modal header>strong{font-size:28px;color:#ff5960;text-align:right}.challenge-detail-modal header>strong small{display:block;font-size:6px;color:#9ca9b8}.challenge-detail-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(100px,1fr));gap:6px;margin-top:10px}.challenge-detail-kpis>div,.challenge-detail-modal section{border:1px solid #273648;border-radius:11px;background:#07101a;padding:8px}.challenge-detail-kpis span,.challenge-detail-modal h3{font-size:7px;color:#91a0b2;font-weight:1000}.challenge-detail-kpis b{display:block;margin-top:2px;font-size:17px}.challenge-detail-modal section{margin-top:8px}.challenge-detail-modal h3{margin:0 0 7px;color:#ff5960;font-size:9px}.challenge-detail-hits{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:5px}.challenge-detail-hits span,.challenge-detail-visits span{border-radius:8px;background:#0d1824;padding:6px;text-align:center}.challenge-detail-hits small,.challenge-detail-visits small{display:block;font-size:7px;color:#8e9cad}.challenge-detail-hits b,.challenge-detail-visits b{display:block;margin-top:2px}.challenge-detail-positions{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}.challenge-detail-positions>div{border-radius:9px;background:#0d1824;padding:7px}.challenge-detail-positions span,.challenge-detail-positions small{display:block;font-size:7px;color:#8e9cad}.challenge-detail-positions b{display:block;font-size:16px;color:#ff6268;margin:2px 0}.challenge-detail-visits{display:flex;gap:4px;overflow-x:auto}.challenge-detail-visits span{min-width:48px}.challenge-detail-visits b{font-size:15px}
@media(max-width:760px){.challenge-lb-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.challenge-kpi-block{min-height:56px;padding:7px 9px;gap:7px}.challenge-kpi-label{font-size:7px}.challenge-kpi-value{font-size:10px}}@media(max-width:620px){.challenge-lb-head{grid-template-columns:50px minmax(0,1fr) 66px}.challenge-filter-button{height:44px}.challenge-filter-button span{font-size:6px}.challenge-lb-row{grid-template-columns:34px minmax(0,1fr) 54px;grid-template-areas:'rank player score' 'meta meta detail';gap:5px}.challenge-lb-row>strong{grid-area:rank;font-size:14px}.challenge-lb-player{grid-area:player;grid-template-columns:34px minmax(0,1fr)}.challenge-lb-player>img,.challenge-lb-player>i{width:34px;height:34px}.challenge-lb-row>em{grid-area:score;font-size:18px}.challenge-lb-meta{grid-area:meta;padding-left:39px}.challenge-lb-detail{grid-area:detail}.challenge-detail-modal>header{grid-template-columns:46px minmax(0,1fr) auto 32px}.challenge-detail-avatar{width:44px;height:44px}.challenge-detail-hits{grid-template-columns:repeat(3,minmax(0,1fr))}.challenge-detail-positions{grid-template-columns:1fr}.filter-choice-grid.scope{grid-template-columns:1fr}.challenge-lb-kpis{grid-template-columns:1fr}.challenge-kpi-block{grid-template-columns:30px auto 1px minmax(0,1fr)}}
`;
