import React from 'react';
import StatsTrainingLeaderboards from './StatsTrainingLeaderboards';
import TrainingTeamRankings from './TrainingTeamRankings';
import TrainingProfileCard from '../profile/TrainingProfileCard';
import HubGlyph from '../../training/ui/TrainingHubGlyph';
import './trainingStatsP23.css';
export default function TrainingRankingsHub({modeOptions}:{modeOptions:{id:string;name:string}[]}){
 const [view,setView]=React.useState<'players'|'teams'|'profile'>('players');
 return <section className="p23stats"><nav className="p23nav" aria-label="Classements Training">{([['players','records','JOUEURS'],['teams','mastery','ÉQUIPES'],['profile','skills','MON COMPTE']] as const).map(([id,icon,label])=><button key={id} aria-pressed={id===view} onClick={()=>setView(id)}><HubGlyph name={icon} size={25}/>{label}</button>)}</nav>{view==='players'?<StatsTrainingLeaderboards modeOptions={modeOptions} defaultModeId="training_time_attack"/>:view==='teams'?<TrainingTeamRankings initialOpen/>:<TrainingProfileCard/>}</section>;
}
