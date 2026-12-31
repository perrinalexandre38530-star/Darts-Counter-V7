import fs from 'node:fs/promises';
import * as mod from 'node:module';
import path from 'node:path';
export async function loadPublicCatalog(root) {
 async function url(file,imports={}) {
  let src=await fs.readFile(path.join(root,file),'utf8');
  for(const [key,value] of Object.entries(imports))src=src.replaceAll('"'+key+'"','"'+value+'"');
  const js=mod.stripTypeScriptTypes?mod.stripTypeScriptTypes(src,{mode:'transform'}):(await import('typescript')).default.transpileModule(src,{compilerOptions:{module:99,target:9}}).outputText;
  return 'data:text/javascript;base64,'+Buffer.from(js).toString('base64');
 }
 const wave=await url('src/games/dartsWave61.ts');
 const {DARTS_GAMES}=await import(await url('src/games/dartsGameRegistry.ts',{'./dartsWave61':wave}));
 const {DARTS_PUBLIC_RULE_AUDIT}=await import(await url('src/games/dartsPublicRulesAudit.ts'));
 const {TOSSIT_MODES}=await import(await url('src/pages/tossit/tossitEngine.ts'));
 const {en}=await import(await url('src/i18n/en.ts'));
 const exclusive=new Set(['darts_firefighter','crados','bss_king','attrape_moi','loterie','menteur','president','kilo_de_merde','pendu','cargo','ptit_hun']);
 const publicGames=DARTS_GAMES.some(g=>g.id==='training_finish_do')?DARTS_GAMES:[...DARTS_GAMES,{id:'training_finish_do',label:'FINISH DO',category:'training',entry:'training',tab:'training',ready:true,infoBody:'Entraînement aux sorties Double Out : termine sur un double ou BULL50. En cas de BUST, le score revient à sa valeur de début de volée. Awena propose des combinaisons et des plans B.'}];
 const english={
 x01:'Reach exactly zero. Each dart scores its single, double or triple value. Double-in and double-out depend on the setup; a bust occurs if the score goes below zero or violates the selected finish rule. First to finish wins.',
 challenge:'Choose a target from 1 to 20 or Bull and a number of visits. On numbers, singles score 1, doubles 2 and triples 3; on Bull, 25 scores 1 and double Bull 50 scores 2. Other hits score zero. The game records the score, hit rate and S/D/T/25/50/MISS breakdown.',
 cricket:'Targets are 15 through 20 and Bull. Close each target with three marks, then score on it while the opponent has not closed it. Win by closing all targets and leading on points, or by closure alone depending on the setup.',
 darts_poker:'A dynamic market assigns one visible card to each sector 1–20. A hit collects the card and replaces it. Build the best five-card hand in six darts. Doubles earn exchange tokens, triples and Bull earn choice tokens, double Bull earns a joker.',
 cargo:'Complete series contracts to load pallets into your truck. Variants add free loading, exact capacity, fragile goods, urgency, convoy, long journey and package delivery with bonuses up to five hits.',
 killer:'Each player has a number. Become a Killer by hitting your number according to the setup, then eliminate others by hitting theirs. Depending on the rules, players are eliminated when lives or points reach zero. Last survivor wins.',
 shanghai:'The target changes each round. Only hits on the current number score. A Shanghai means one single, one double and one triple of that target in one visit. Depending on the setup, a Shanghai wins immediately or highest total wins.',
 battle_royale:'Elimination rounds: players can be knocked out for failed objectives or reaching zero points under the chosen rules. Last remaining player wins.',
 warfare:'Team game: protect your soldiers and hit opposing targets. Singles, doubles and triples injure or eliminate soldiers according to the variant. Some variants allow friendly fire, revival or healing. Eliminate all enemy soldiers to win.',
 five_lives:'Five lives per player and three darts per visit. Classic requires beating the previous score; Relay accepts matching or beating it. Failure costs a life, and every visit becomes the next target. Last survivor wins.',
 gros_6:'Start on S6. Hit the current target in three darts or lose a life; a successful hit lets you set the next target. Individual and team play, individual lives or shared lives, bots, Bull and double Bull, special outer zones and difficulty variants are defined in the mode.',
 golf:'Play nine or eighteen holes, each with a target number or a list of targets. Single, double and triple scoring depends on the variant; typically the lowest score wins.',
 scram:'Cricket-style roles: one team closes targets while the other scores on open targets, then swap roles. Highest total points wins.',
 closest_center:'Camera-based precision mode. The AI registers each player’s three darts at setup and checks that they look distinct. During play the camera identifies new hits, assigns them to players or teams, measures distance to the centre and ranks darts. Use visibly distinct colours, flights, shafts or patterns.',
 ptit_hun:'Lowest score wins. Default scoring: small single ×1, large single ×10, double value ×2, triple value ×3, Bull25 ×4, miss multiplies total by 5 and double Bull halves it. Optional special rules include Triple Nul, the Hun Shield and Absolute Zero; jackpot zones on doubles or triples can cancel a visit to zero.',
 enculette:'Add each visit’s score over a chosen number of rounds. A zero visit incurs a 50-point penalty. Reach the optional target first or finish with the highest score.',
 cricket_tactics:'Close 15–20, DOUBLE, TRIPLE and BULL with three marks per target. Double Bull 50 can be assigned to Bull (+2) or Double (+1).',
 cricket_master:'Close 15–20 and Bull using only doubles. The Arcade option can also allow triples.',
 cricket_low_ball:'Close numbers 1–6 and Bull with three marks per target.',
 cricket_spanish:'Close 11–20 and Bull. More targets mean a longer game.',
 cricket_random:'Six numbers from 1–20 are drawn at the start; Bull is mandatory.',
 cricket_pick_it:'Choose six numbers from 1–20 before play; Bull remains mandatory.',
 cricket_hidden:'Six secret targets are drawn before the match; players must discover them.',
 cricket_quickie:'Ten-round limit; ranking uses points, closed targets and marks.',
 cricket_mickey_mouse:'Close 15–20, Bull, Double, Triple and three-in-a-bed. Three darts in one bed during one visit earn one BED mark; three marks are required.',
 cricket_wild_mouse:'Same grid as Mickey Mouse, but each dart is assigned to only one condition. BED darts must be three identical hits during one visit.',
 cricket_wild_card:'A random wild-card number changes each round. Hitting it earns one extra closure mark.',
 cricket_sudden_death:'A player trailing by at least 100 points is immediately eliminated. Last remaining player wins; points mode is required.',
 cricket_english:'Two players swap batting and bowling roles. The batter scores points above 40 per visit. The bowler takes one wicket on Bull25 and two on double Bull50. Swap roles after ten wickets.',
 cricket_cut_throat:'When you score on a target you have closed but an opponent has not, points are added to opponents still open on that target instead of to your own total.',
 killer_progressive:'Each player receives a number with a non-dominant-hand throw. Hit your number to build up to five hearts: single 1, double 2, triple 3. At five hearts you become a Killer and can remove opponents’ hearts. You lose Killer status below five; elimination occurs only below zero.',
 super_bull:'Bull25 scores 25, Bull50 scores 50; all other hits are misses. Three darts per visit. Arcade supports profiles, bots and saved teams. Highest total after rounds wins, or first to the configured target.',
 jdc:'19 visits per player: Shanghai 10–15, D1–D20 plus Bull 50, then Shanghai 15–20. Bonuses: Shanghai 100, target doubles 50 and target Bull 100. Highest total wins in duel, multiplayer or two teams of two.',
 happy_mille:'Score race over a chosen number of rounds. Default target 1000, adjustable. First to reach it wins; otherwise highest total wins.',
 v170:'Two variants: exact 170 in three darts or a race to finish 170 double-out across multiple visits. Each player keeps their own remaining score.',
 count_up:'Add points over a chosen number of rounds. First to the optional target wins; otherwise highest total wins.',
 halve_it:'Each round has a target. Valid hits add their value; a visit with no valid hit halves the current total. Highest score after the final target wins. Solo, multiplayer, teams and bots.',
 bobs_27:'Start at 27. Aim at D1 through D20, then double Bull. Each hit adds the target double’s value; no hits in three darts subtracts that value. Players, teams, bots, history and statistics.',
 knockout:'Score-based elimination, a configurable variant similar to Five Lives.',
 shooter:'Precision race through a target sequence, with configurable marks, single/double/triple zones and penalties. Players, teams, bots, history and statistics.',
 training_finish_do:'Practise double-out finishes on a double or Bull50. A bust restores the score at the start of the visit. Awena suggests combinations and alternatives.'
 };
 const games=publicGames.filter(g=>['games','training'].includes(g.entry)&&g.id!=='top_10_training').map(g=>{
  const audit=DARTS_PUBLIC_RULE_AUDIT[g.id],development=audit?audit.status==='development':!g.ready||g.tab==='mode_not_ready';
  return {...g,development,group:development?'development':exclusive.has(g.id)?'exclusive':g.category,labelEN:en['landing.game.'+g.id+'.label']||g.label,infoEN:en['landing.game.'+g.id+'.info']||english[g.id]||null};
 });
 return {games,tossit:TOSSIT_MODES};
}
export const tossitEN={
 classic:'Black jack, count stuck darts and special bonuses. First to 13 points.',
 speed:'Simultaneous throws, stuck darts, penalties and a 21-point target.',
 target:'Rings worth 1, 2 and 3 points. Reach exactly 21.',
 duel:'Six coloured darts and a black jack thrown last. The jack must stick to score. First to 21.',
 border:'Cross the border; the dart closest to the line decides the round. First to 13.',
 tictac:'4×4 grid (line of 3) or 5×5 (line of 4), alternating throws.',
 battle:'Simultaneous throws. Most stuck darts throws the black jack; closest wins the round. MSS round format.',
 sniper:'Be first to stack a dart on the Mega Dart to win instantly!',
 conquest:'A colour and number of darts to reach: first successful team wins a round (MSS format).',
 river:'Hit zones in the opposing camp and avoid the river, which ends your turn. First team to 50 points.',
 cornhole:'3 points in the hole, 1 on the board, cancellation scoring and double bust. Exactly 21.',
 goalkeeper:'Aim at goal zones: −1 to 3 points per dart, first to 11 points.',
 football_pitch:'Attacker versus defender: build a path of darts to goal, first to 5 goals.',
 thief_cop:'4 rounds (or 2 quick rounds), alternating roles, arrests and takedowns. Only the cop scores.',
 reach:'Skill challenge: best height and number of stuck darts. MSS ranking over 3 or 5 attempts.',
 rainbow:'Rings, patterns and towers: creative challenge using MSS scoring over 3 or 5 attempts.',
 chores:'Chore board: assign chores, cancel with Kiss, win a free day. 3 or 5 MSS rounds without competitive ranking.',
 bottle:'Find the dart closest to the bottle and shots stuck on it. Alcohol-free family MSS scoring.'
};
