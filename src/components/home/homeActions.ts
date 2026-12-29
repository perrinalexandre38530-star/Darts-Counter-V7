/** Home navigation: only existing application routes, no synthetic match identifiers. */
export type HomeAction = { tab: string; params?: Record<string, unknown>; label: string; image: string };
const action = (tab:string,label:string,image:string,params?:Record<string,unknown>):HomeAction => ({tab,label,image,params});
export const isPatchNote = (item:{id?:string;title?:string}) =>
  /^(?:feed-)?(?:changelog|patch[-_ ]?notes?)(?:[-_ ]|$)/i.test(item.id || "") ||
  /\bpatch\s*notes?\b|\bnotes de (?:version|mise à jour)\b/i.test(item.title || "");
export function modeAction(sport:string,id:string):HomeAction | undefined {
  if(sport==="tossit") {
    const mode=id.replace(/^tossit[-_]/,"").replace(/^colors$/,"conquest");
    if(["classic","rainbow","reach","battle","conquest","sniper","river","speed","target","bottle","thief_cop","goalkeeper","cornhole","football_pitch","chores"].includes(mode))
      return action("tossit_config","mode","tossit_"+mode,{mode});
  }
  if(sport==="bowling" && /^bowling_(classic|no_tap_[89]|baker|handicap)$/.test(id)) return action("games","mode",id,{precisionSport:sport,precisionSection:"entry",bowlingVariant:id.slice(8).replace(/_/g,"-"),precisionReturn:"home"});
  if(sport==="axethrowing" && id==="axethrowing_sport") return action("games","mode",id,{precisionSport:sport,precisionSection:"entry",precisionReturn:"home"});
  if(sport==="dicegame"){
    const preset=({dice_duel:"duel",dice_race:"race",dice_10k:"tenk"} as Record<string,string>)[id];
    if(preset)return action("dice_config","mode",id,{preset});
    if(["dice_421","dice_yams","dice_farkle","dice_poker"].includes(id))return action(id+"_config","mode",id);
  }
  if(sport==="foot" && /^foot_(penalty|1v1|2v2|3v3|5v5|7v7|8v8|11v11)$/.test(id))return action("foot_config","mode",id,{format:id.slice(5)});
  if(sport==="pingpong" && /^pingpong_(match_1v1|match_2v2|match_2v1|tournante|training)$/.test(id)) return action("pingpong_config","mode",id.replace("match_",""),{mode:id.slice(9)});
  if(sport==="molkky" && /^molkky_(classic|rapide|custom)$/.test(id))return action("molkky_config","mode",id,{preset:id==="molkky_rapide"?"fast":id.slice(7)});
  if(sport==="babyfoot" && /^babyfoot_(1v1|2v2|2v1)$/.test(id)){
    const presetMode=id.slice(9),mode="match_"+presetMode;
    return action("babyfoot_config","mode",id,{mode,meta:{kind:"teams",teams:2,teamSizeA:presetMode==="1v1"?1:2,teamSizeB:presetMode==="2v2"?2:1},presetCategory:"match",presetVariantId:mode,presetMode});
  }
  if(sport==="petanque"){
    const modes:Record<string,[string,number]>={petanque_1v1:["simple",3],petanque_free_for_all:["ffa3",3],petanque_2v2:["doublette",6],petanque_3v3:["triplette",6],petanque_4v4:["quadrette",8]};
    const m=modes[id];
    if(m)return action("petanque_config","mode",id,{mode:m[0],maxEndPoints:m[1],meta:m[0]==="ffa3"?{kind:"ffa",players:3}:m[0]==="simple"?{kind:"teams",teams:2,teamSize:1}:{kind:"teams"}});
  }
  if(sport==="running" && /^running_(free|easy|intervals|long|pacer)$/.test(id))return action("games","mode",id,{runningPresetId:id.slice(8)});
  if(sport==="fit" && /^fit_(free|push|pull|legs|full)$/.test(id))return action("games","mode",id,{fitTemplateId:id.slice(4),fitAutoStart:false});
  return undefined;
}
export function homeInfoAction(sport:string,id:string,profileId?:string|null):HomeAction {
  const pid=profileId?{initialPlayerId:profileId,playerId:profileId}: {};
  const stats=(sub="dashboard")=>action("statsHub","stats",sub==="killer"?"killer":sub==="x01_multi"?"x01":"statistics_center_universal",{tab:"stats",mode:"active",initialStatsSubTab:sub,...pid});
  const history=()=>action("statsHub","history","history",{tab:"history"});
  const games=()=>action("games","games","menu_games");
  const training=()=>action("training","training","training_center");
  const mode=modeAction(sport,id); if(mode)return mode;
  if(sport==="darts"){
    if(id==="last-records"||id==="x01multi")return stats("x01_multi");
    if(id==="last-local-match")return history();
    if(id==="last-online-match"||id==="online-leader"||id==="online")return action("stats_online","onlineStats","statistics_center_universal");
    if(id==="killer-summary"||id==="killer")return stats("killer");
    if(id==="cricket")return stats("cricket");
    if(["training-summary","trainingx01","clock"].includes(id))return action("statsHub","trainingStats","training_center",{tab:"training",...pid});
    if(id==="records")return stats();
    if(id==="feed-dartsets-stats")return stats("dartsets");
    if(id==="feed-tournaments-local")return action("tournaments","competitions","menu_games");
    if(id==="ctx-start"||id.startsWith("ctx-start-"))return action("x01_config_v3","mode","x01");
    if(id.startsWith("ctx-killer-"))return action("killer_config","mode","killer");
    if(id==="tip-clock"||id.startsWith("ctx-clock-"))return action("training_clock","training","training_center");
    if(id.startsWith("ctx-online-"))return action("online","online","menu_games",{tab:"play"});
    if(id==="tip-of-day"||id==="tip-training"||id.startsWith("ctx-training-")||id.startsWith("ctx-fav-"))return training();
    if(id==="tip-news"||id.startsWith("feed-"))return games();
    return stats();
  }
  if(sport==="bowling"||sport==="axethrowing")return action(sport==="bowling"?"bowling_tenpin_stats":"axe_local_stats","stats","statistics_center_universal",{precisionSport:sport,...(profileId?{playerId:profileId}:{})});
  if(sport==="babyfoot"){
    if(id.startsWith("bf-home-results"))return action("babyfoot_stats_center","stats","babyfoot_stats_center",{scope:"active"});
    if(id.startsWith("bf-home-league"))return action("babyfoot_stats_center","stats","babyfoot_stats_center",{scope:"active"});
    if(id==="bf-news-tournament")return action("tournaments","competitions","menu_games",{forceMode:"babyfoot"});
    if(id==="bf-news-league")return action("babyfoot_league","competitions","menu_games");
    if(id==="bf-news-finished")return action("babyfoot_stats_history","history","history",{section:"history"});
    if(id==="bf-news-match")return action("babyfoot_play","match","menu_games");
    if(id.startsWith("bf-news-tip"))return action("babyfoot_menu","training","training_center",{section:"training"});
    if(id==="bf-news-fun")return action("babyfoot_menu","games","menu_games",{section:"match"});
    if(id.startsWith("bf-home-news"))return games();
    return action("babyfoot_stats_center","stats","babyfoot_stats_center",{scope:"active"});
  }
  if(sport==="petanque"){
    if(id==="petanque-results")return action("petanque_stats_history","history","history");
    if(id==="petanque-events")return action("petanque_tournaments","competitions","menu_games");
    if(["petanque-tip","petanque-news","petanque-new"].includes(id))return games();
    return action("petanque_stats_players","stats","statistics_center_universal",{mode:"active",profileId});
  }
  if(sport==="pingpong"){
    if(id==="pp-resume")return action("pingpong_play","match","menu_games");
    if(id==="pp-results")return action("pingpong_stats_history","history","history");
    if(id==="pp-events")return action("tournaments","competitions","menu_games");
    if(id==="pp-tips"||id==="pp-tip")return action("pingpong_config","training","pingpong_training",{mode:"training"});
    if(id==="pp-news"||id==="pp-new")return games();
    return stats();
  }
  if(sport==="running"){
    if(id==="running-routes")return action("games","routes","menu_games",{runningOpenRoutes:true});
    if(id==="running-community")return action("online","online","menu_games",{tab:"nearby"});
    if(id==="running-pacer")return action("games","mode","menu_games",{runningPresetId:"pacer"});
    if(id==="running-start"||id==="running-gps")return games();
    if(id==="running-devices")return action("stats","stats","statistics_center_universal",{runningStatsTab:"sync"});
    if(id==="running-records")return action("games","stats","statistics_center_universal",{runningView:"records"});
    if(id==="running-journal")return action("stats","history","history",{runningStatsTab:"history"});
    if(["running-coach","running-week-goal","running-plan","running-next-workout","running-recovery"].includes(id))return action("running_plan","plan","training_center",{runningPlanTab:id==="running-week-goal"?"goal":"program"});
    return action("stats","stats","statistics_center_universal",{runningStatsTab:"performance"});
  }
  if(sport==="fit"){
    if(id==="fit-goal")return action("fit_plan","plan","training_center");
    if(id==="fit-activity")return action("statsHub","history","history",{tab:"history",fitView:"history",...pid});
    return action("statsHub","stats","statistics_center_universal",{tab:"stats",fitView:id==="fit-score"||id==="fit-records"||id==="global"?"overview":"progress",...pid});
  }
  if(sport==="esports")return action("esports_stats","stats","statistics_center_universal");
  if(sport==="tossit")return action("tossit_stats","stats","statistics_center_universal");
  if(sport==="foot"&&id==="foot-tip-next")return games();
  if(sport==="foot")return history();
  return stats();
}
