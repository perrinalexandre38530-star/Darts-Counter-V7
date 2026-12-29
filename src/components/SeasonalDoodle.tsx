import React from 'react';
import { getAppSeason, type AppSeason } from '../lib/seasonalThemes';
import './seasonalDoodle.css';
import { getSeasonalDecorationsEnabled, setSeasonalDecorationsEnabled, subscribeSeasonalDecorations } from '../lib/seasonalDecorationPreference';
import autumnBranch from '../assets/seasonal/autumn-oak-corner.webp';
import winterBranch from '../assets/seasonal/winter-oak-corner.webp';
import springBranch from '../assets/seasonal/spring-oak-corner.webp';
import summerBranch from '../assets/seasonal/summer-oak-corner.webp';

type Props = { season?: AppSeason; variant?: 'title' | 'cover'; className?: string };
type Motif = { x:number; y:number; s?:number; r?:number; delay?:number; className?: string };

type VarStyle = React.CSSProperties & Record<string, string | number>;

const MapleLeafShape = () => (
  <>
    <path d="M0 39l-7-15-18 6 4-17-23-10 16-8-11-17 20 3 4-16L0-22l16-13 4 16 20-3-10 17 16 8-24 10 5 17-19-6Z" fill="url(#mss-maple-fill)" stroke="#ffd27b" strokeWidth="2.4" strokeLinejoin="round"/>
    <path d="M0 39V-24M0 9l-22-20M0 9l22-20M0 23l-17-9M0 23l17-9" stroke="#702b15" strokeWidth="2.2" fill="none" opacity=".7" strokeLinecap="round"/>
    <path d="M0 36l-4-13" stroke="#ffde9e" strokeWidth="1.2"/>
  </>
);

const MapleLeaf = ({ x, y, s = 1, r = 0, delay = 0, className = '', shade = 0 }: Motif & { className?: string; shade?: number }) => (
  <g className={className} style={{ animationDelay: `-${delay}s`, filter: `hue-rotate(${shade}deg)` }} transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
    <MapleLeafShape />
  </g>
);

/** Trajectoire SVG en coordonnées du viewBox : départ branche -> sol -> disparition -> reprise. */
const FallingLeaf = ({ x, y, s = 1, r = 0, delay = 0, drift = 50, drop = 190, duration = 9 }: Motif & { drift?: number; drop?: number; duration?: number }) => {
  const start = `-${delay}s`;
  const endY = y + drop;
  const nearGround = drop * .92;
  return <g className="mss-falling-leaf" aria-hidden="true">
    <g>
      <animateTransform attributeName="transform" type="translate"
        values={`${x} ${y};${x + drift*.16} ${y + drop*.24};${x+drift*.7} ${y+drop*.58};${x+drift} ${y+nearGround};${x+drift*.92} ${endY}`}
        keyTimes="0;.24;.58;.91;1" dur={`${duration}s`} begin={start} repeatCount="indefinite"/>
      <animate attributeName="opacity" values="0;1;1;1;0" keyTimes="0;.08;.8;.94;1" dur={`${duration}s`} begin={start} repeatCount="indefinite"/>
      <g transform={`scale(${s})`}>
        <g>
          <animateTransform attributeName="transform" type="rotate" values={`${r};${r+26};${r-21};${r+80};${r+108}`} keyTimes="0;.24;.58;.91;1" dur={`${duration}s`} begin={start} repeatCount="indefinite"/>
          <MapleLeafShape />
        </g>
      </g>
    </g>
  </g>;
};

const Pumpkin = ({ x, y, s = 1 }: Motif) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <ellipse cx="0" cy="7" rx="42" ry="29" fill="#7c290d" opacity=".45"/>
    <path d="M-42 0q-2-35 30-33Q0-44 12-33q32-2 30 33 2 32-42 31Q-44 32-42 0Z" fill="url(#mss-pumpkin-fill)" stroke="#ffb05a" strokeWidth="2.7"/>
    <path d="M-15-30q-20 27-5 58M15-30q20 27 5 58M0-33q-12 28 0 60" fill="none" stroke="#933b18" strokeWidth="3" opacity=".7"/>
    <path d="M0-31q-8-17 10-24" stroke="#739548" strokeWidth="7" fill="none" strokeLinecap="round"/>
    <path d="M8-40q19-12 25 0-13 12-25 0Z" fill="#78a04c" stroke="#b6c76c" strokeWidth="1.5"/>
    <path d="M-30-10q7-15 15-17" stroke="#ffd38b" opacity=".65" strokeWidth="3" fill="none" strokeLinecap="round"/>
  </g>
);

const FlakeShape = () => (
  <>
    {[0, 60, 120].map((a) => <g key={a} transform={`rotate(${a})`}><path d="M-25 0H25M-19-6l6 6-6 6M19-6l-6 6 6 6M-10-5l5 5-5 5M10-5l-5 5 5 5"/></g>)}
    <circle r="3" fill="#fff" stroke="none"/>
  </>
);

const Flake = ({ x, y, s = 1, delay = 0, className = '' }: Motif & { className?: string }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} className={`mss-doodle-snowflake ${className}`.trim()} style={{ animationDelay: `-${delay}s` }} stroke="#dff9ff" strokeWidth="2.7" strokeLinecap="round" fill="none">
    <FlakeShape />
  </g>
);

const FallingFlake = ({ x, y, s = 1, delay = 0, drift = 26, drop = 240, duration = 10 }: Motif & { drift?: number; drop?: number; duration?: number }) => {
  const style: VarStyle = {
    '--mss-x': `${x}px`,
    '--mss-y': `${y}px`,
    '--mss-drift-1': `${drift * 0.45}px`,
    '--mss-drift-2': `${drift}px`,
    '--mss-drop': `${drop}px`,
    '--mss-duration': `${duration}s`,
    animationDelay: `-${delay}s`,
  };
  return (
    <g className="mss-fall-snow" style={style} stroke="#dff9ff" strokeWidth="2.5" strokeLinecap="round" fill="none">
      <g transform={`scale(${s})`} className="mss-fall-snow-spin">
        <FlakeShape />
      </g>
    </g>
  );
};


const BranchFlurryFlake = ({ x, y, s = 1, delay = 0, drift = 20, drop = 88, duration = 6.8, spin = 120 }: Motif & { drift?: number; drop?: number; duration?: number; spin?: number }) => {
  const start = `-${delay}s`;
  return (
    <g aria-hidden="true" stroke="#dff9ff" strokeWidth="2.6" strokeLinecap="round" fill="none">
      <g>
        <animateTransform
          attributeName="transform"
          type="translate"
          values={`${x} ${y};${x + drift * 0.18} ${y + drop * 0.28};${x + drift} ${y + drop * 0.72};${x + drift * 0.7} ${y + drop}`}
          keyTimes="0;.28;.72;1"
          dur={`${duration}s`}
          begin={start}
          repeatCount="indefinite"
        />
        <animate
          attributeName="opacity"
          values="0;1;1;0"
          keyTimes="0;.1;.82;1"
          dur={`${duration}s`}
          begin={start}
          repeatCount="indefinite"
        />
        <g transform={`scale(${s})`}>
          <g>
            <animateTransform
              attributeName="transform"
              type="rotate"
              values={`0;${spin * 0.35};${spin * 0.74};${spin}`}
              keyTimes="0;.28;.72;1"
              dur={`${duration}s`}
              begin={start}
              repeatCount="indefinite"
            />
            <FlakeShape />
          </g>
        </g>
      </g>
    </g>
  );
};

const Fir = ({ x, y, s = 1 }: Motif) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-7 0V-115H8V0" fill="#58463a"/>
    <path d="M0-150l-35 54h14l-36 44h16L-65-10H65L41-52h16L21-96h14Z" fill="url(#mss-fir-fill)" stroke="#a9e8ed" strokeWidth="2"/>
    <path d="M-24-107q22 5 24-25 10 27 25 28M-42-55q22-4 42 0t42 0M-55-13q24-8 55 0t55 0" stroke="#f1fcff" strokeWidth="9" fill="none" strokeLinecap="round" opacity=".95"/>
  </g>
);

const Blossom = ({ x, y, s = 1, r = 0, delay = 0 }: Motif) => (
  <g className="mss-doodle-blossom" style={{ animationDelay: `-${delay}s` }} transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
    {[0,72,144,216,288].map((a) => <path key={a} transform={`rotate(${a})`} d="M0-3Q-24-18-9-35Q1-43 9-35Q24-18 0-3Z" fill="url(#mss-blossom-fill)" stroke="#fff2f3" strokeWidth="1.6"/>)}
    <circle r="9" fill="#ffda71" stroke="#fff1a5" strokeWidth="2"/>
    <circle r="3" fill="#fff7bf"/>
  </g>
);

const Bee = ({ x, y, s = 1, delay = 0, range = 42 }: Motif & { range?: number }) => {
  const style: VarStyle = {
    '--mss-x': `${x}px`,
    '--mss-y': `${y}px`,
    '--mss-range': `${range}px`,
    animationDelay: `-${delay}s`,
  };
  return (
    <g className="mss-bee-flight" style={style}>
      <g transform={`scale(${s})`} className="mss-bee-wingbeat">
        <ellipse cx="0" cy="0" rx="10" ry="7" fill="#f4b11e" stroke="#603b06" strokeWidth="1.4"/>
        <path d="M-3-6h2M1-6h2M5-6h2" stroke="#5d3b09" strokeWidth="1.6"/>
        <ellipse cx="-10" cy="0" rx="4.5" ry="4.1" fill="#4f2d08"/>
        <ellipse cx="2" cy="-7" rx="5" ry="3" fill="#eefbff" opacity=".82" className="mss-bee-wing-left"/>
        <ellipse cx="8" cy="-7" rx="5" ry="3" fill="#eefbff" opacity=".82" className="mss-bee-wing-right"/>
        <path d="M-11-3q-3-4-7-5M-9 3q-4 3-6 6" stroke="#4f2d08" strokeWidth="1.1" fill="none" strokeLinecap="round"/>
      </g>
    </g>
  );
};

const SummerLeaf = ({ x, y, s = 1, r = 0, className = '' }: Motif & { className?: string }) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`} className={className}>
    <path d="M0 47Q-66-13 0-62Q70-9 0 47Z" fill="url(#mss-summer-leaf)" stroke="#c4e794" strokeWidth="2"/>
    <path d="M0 42V-52M0 8l-29-28M0-11l21-22M0 29l24-24" stroke="#b7edb3" strokeWidth="2" fill="none"/>
  </g>
);

const HeatWave = ({ x, y, width = 110, delay = 0 }: { x: number; y: number; width?: number; delay?: number }) => {
  const style: VarStyle = { '--mss-wave-shift': `${width * 0.12}px`, animationDelay: `-${delay}s` };
  return (
    <path className="mss-heat-wave" style={style} d={`M${x} ${y}q${width*0.16} -12 ${width*0.32} 0t${width*0.32} 0t${width*0.32} 0`} stroke="#ffe6a5" strokeWidth="4" fill="none" strokeLinecap="round" opacity=".7"/>
  );
};

const Garland = ({ cover, width = 1000 }: { cover: boolean; width?: number }) => {
  const y = cover ? 50 : 40;
  const bulbs = [90, 170, 250, 330, 410, 500, 590, 670, 750, 830, 910];
  const colors = ['#ff6b6b', '#ffe16b', '#72f0ff', '#98ff7a', '#ff8be5'];
  return (
    <g>
      <path transform={`scale(${width/1000} 1)`} d={`M40 ${y}Q140 ${y+22} 240 ${y}T440 ${y}T640 ${y}T840 ${y}T960 ${y+2}`} fill="none" stroke="#2f4e65" strokeWidth="4" opacity=".75"/>
      {bulbs.map((baseX, i) => {
        const x=baseX*width/1000;
        const yy = y + 8 + Math.sin(i / 1.4) * 9;
        return (
          <g key={x} className="mss-doodle-garland-light" style={{ animationDelay: `${i * 0.45}s` }}>
            <path d={`M${x} ${yy-11}v9`} stroke="#f2ffff" strokeWidth="1.5" opacity=".8"/>
            <rect x={x-3} y={yy-4} width="6" height="4" rx="1.5" fill="#d9f4ff" opacity=".75"/>
            <ellipse cx={x} cy={yy+4} rx="7" ry="10" fill={colors[i % colors.length]} opacity=".95"/>
            <ellipse cx={x} cy={yy+4} rx="14" ry="18" fill={colors[i % colors.length]} opacity=".18"/>
          </g>
        );
      })}
    </g>
  );
};

const AutumnDetails = ({ cover, compact, width = 1000 }: { cover: boolean; compact: boolean; width?: number }) => {
  const px=(x:number)=>x*width/1000;
  const ground = cover ? 402 : 338;
  const pile: Array<[number,number,number,number]> = [
    [10,ground-12,.68,-39],[48,ground-3,.82,38],[83,ground-23,.65,-14],
    [125,ground-7,.82,41],[162,ground-29,.62,13],[199,ground-4,.73,-37],
    [236,ground-14,.57,39],[271,ground+4,.55,-21],[305,ground+11,.44,11],
    [690,ground+12,.46,-28],[727,ground+6,.52,30],[763,ground-13,.65,-24],
    [801,ground-5,.74,43],[840,ground-28,.65,-12],[875,ground-9,.82,-42],
    [913,ground-22,.7,22],[956,ground-5,.8,-19],[994,ground-14,.66,34],
    [38,ground-42,.43,-8],[115,ground-46,.46,28],[214,ground-35,.48,-12],
    [783,ground-38,.46,22],[891,ground-47,.47,-17],[968,ground-38,.46,13]
  ];
  // Des trajectoires distinctes, attachées à un point précis de la ramure.
  const falling: Array<[number,number,number,number,number,number,number,number]> = [
    [84,66,.46,-17,0,38,ground-66,8.6],
    [166,72,.38,29,2.6,25,ground-72,9.4],
    [236,57,.43,-24,5.1,51,ground-57,11.2],
    [39,109,.34,13,6.8,30,ground-109,10.3],
    [923,68,.47,17,1.3,-41,ground-68,9.1],
    [840,65,.39,-25,4.2,-35,ground-65,10.8],
    [765,69,.42,23,6.1,-48,ground-69,11.7],
    [961,109,.35,-19,7.4,-29,ground-109,10.1],
  ];
  return <>
    {falling.filter((_,i) => !compact || i % 2 === 0).map(([x,y,z,r,delay,drift,drop,duration],i)=><FallingLeaf key={`fall-${i}`} x={px(x)} y={y} s={z} r={r} delay={delay} drift={drift} drop={drop} duration={duration}/>)}
    <path transform={`scale(${width/1000} 1)`} d={`M-30 ${ground+9}Q35 ${ground-20} 112 ${ground-3}Q207 ${ground-23} 315 ${ground+14}L315 470H-30Z`}
      fill="url(#mss-leaf-bed)" opacity=".73"/>
    <path transform={`scale(${width/1000} 1)`} d={`M1030 ${ground+9}Q965 ${ground-20} 888 ${ground-3}Q793 ${ground-23} 685 ${ground+14}L685 470H1030Z`}
      fill="url(#mss-leaf-bed)" opacity=".73"/>
    {pile.filter((_,i) => !compact || i % 2 === 0).map(([x,y,z,r],i)=><MapleLeaf key={`pile-${i}`} x={px(x)} y={y} s={z} r={r} shade={[-14,0,10,18,-7][i%5]}/>)}
    {/* Le sol reste fixe, les feuilles mobiles s'effacent juste avant de le toucher. */}
  </>;
};

const WinterDetails = ({ cover, compact, width = 1000 }: { cover: boolean; compact: boolean; width?: number }) => {
  const px=(x:number)=>x*width/1000;
  const snowY = cover ? 415 : 306;
  const drop = cover ? 360 : 250;
  return (
    <>
      <Garland cover={cover} width={width} />

      {[ [85,24,.38,0,20,drop,10],[168,54,.28,1.2,-16,drop,11],[248,12,.34,2.4,18,drop,9.5],[330,44,.26,3.5,-22,drop,11.5],[432,26,.31,4.2,16,drop,10.2],[520,10,.36,1.6,-14,drop,12],[612,46,.24,2.8,20,drop,10.6],[708,18,.32,3.2,-18,drop,11.2],[810,36,.3,0.7,12,drop,9.8],[902,16,.34,2.2,-15,drop,10.8] ].filter((_,i) => !compact || i % 2 === 0).map(([x,y,s,d,drift,dropV,dur],i)=><FallingFlake key={`ws-${i}`} x={px(x as number)} y={y as number} s={s as number} delay={d as number} drift={drift as number} drop={dropV as number} duration={dur as number} />)}

      <path transform={`scale(${width/1000} 1)`} d={`M0 ${snowY}Q95 ${snowY-27} 205 ${snowY-7}T405 ${snowY-6}T600 ${snowY-10}T795 ${snowY-7}T1000 ${snowY-9}V500H0Z`} fill="url(#mss-snow-fill)" stroke="#91dfff" strokeWidth="3"/>
      <Fir x={cover ? 78 : 64} y={cover ? 410 : 302} s={cover ? 1.06 : .7} />
      <Fir x={cover ? 150 : 128} y={cover ? 420 : 308} s={cover ? .63 : .45} />
      <Fir x={width-(cover ? 78 : 62)} y={cover ? 410 : 302} s={cover ? 1.06 : .7} />
      <Fir x={width-(cover ? 150 : 128)} y={cover ? 420 : 308} s={cover ? .63 : .45} />
      {/* Aucun flocon statique dans le ciel d'hiver : tous les flocons visibles sont animés. */}
      {[
        [96,90,1.0,1,14,96,7.6,90],
        [190,150,.72,2,-12,84,8.2,-80],
        [310,88,.56,3,16,92,7.4,110],
        [435,170,.5,4,-14,82,8.6,-95],
        [582,90,.62,1,12,90,7.8,85],
        [700,160,.7,5,-15,86,8.9,-105],
        [815,104,.85,2,17,94,7.3,120],
        [910,170,.62,6,-13,84,8.4,-88],
      ].filter((_,i) => !compact || i % 2 === 0).map(([x,y,s,d,drift,dropV,duration,spin],i)=>(
        <BranchFlurryFlake
          key={`mid-flurry-${i}`}
          x={px(x as number)}
          y={y as number}
          s={s as number}
          delay={d as number}
          drift={drift as number}
          drop={dropV as number}
          duration={duration as number}
          spin={spin as number}
        />
      ))}
      {[
        [cover ? 138 : 138, cover ? 246 : 206, .46, 1.1, 16, cover ? 78 : 58, 6.6, 110],
        [cover ? 860 : 862, cover ? 246 : 206, .46, 2.9, -16, cover ? 78 : 58, 6.9, -110],
      ].map(([x,y,s,d,drift,dropV,duration,spin],i)=>(
        <BranchFlurryFlake
          key={`branch-flurry-${i}`}
          x={px(x as number)}
          y={y as number}
          s={s as number}
          delay={d as number}
          drift={drift as number}
          drop={dropV as number}
          duration={duration as number}
          spin={spin as number}
        />
      ))}
    </>
  );
};

const SpringDetails = ({ cover, compact, width = 1000 }: { cover: boolean; compact: boolean; width?: number }) => {
  const px=(x:number)=>x*width/1000;
  const groundY = cover ? 420 : 314;
  return (
    <>
      {[ [205,95,.82,0,0,44],[788,90,.82,1.3,0,40],[140,132,.7,2.4,0,28],[856,136,.7,3.1,0,28] ].filter((_,i) => !compact || i % 2 === 0).map(([x,y,s,d,_,range],i)=><Bee key={i} x={px(x as number)} y={y as number} s={s as number} delay={d as number} range={range as number} />)}
      <path transform={`scale(${width/1000} 1)`} d={`M0 ${groundY+6}Q110 ${groundY-24} 220 ${groundY}T440 ${groundY-2}T680 ${groundY+2}T1000 ${groundY-3}`} stroke="#a5df9c" strokeWidth="5" fill="none" opacity=".9"/>
      <g opacity=".72">
        {[[86, groundY-12],[144, groundY-20],[864, groundY-12],[918, groundY-20],[210,groundY-2],[792,groundY-2]].map(([x,y],i)=><circle key={i} cx={px(x as number)} cy={y as number} r="4.5" fill="#ffd9ec"/>)}
        {[[98, groundY-18],[156, groundY-10],[852, groundY-18],[906, groundY-10],[226,groundY+3],[774,groundY+3]].map(([x,y],i)=><circle key={`y-${i}`} cx={px(x as number)} cy={y as number} r="3.8" fill="#ffe56f"/>)}
      </g>
    </>
  );
};

const SummerDetails = ({ cover, compact, width = 1000 }: { cover: boolean; compact: boolean; width?: number }) => {
  const px=(x:number)=>x*width/1000;
  const sunX = width-(cover ? 142 : 128);
  const sunY = cover ? 76 : 66;
  const shoreY = cover ? 420 : 316;
  return (
    <>
      <g className="mss-sun-pulse">
        <circle cx={sunX} cy={sunY} r={cover ? 54 : 42} fill="url(#mss-sun-halo)"/>
        <circle cx={sunX} cy={sunY} r={cover ? 25 : 21} fill="url(#mss-sun-fill)" stroke="#fff0a9" strokeWidth="3"/>
        {Array.from({ length: 12 }, (_, i) => <path key={i} transform={`rotate(${i * 30} ${sunX} ${sunY})`} d={`M${sunX} ${cover ? 42 : 35}v-15`} stroke="#ffdb83" strokeWidth="4" strokeLinecap="round"/>) }
      </g>
      <HeatWave x={px(260)} y={cover ? 136 : 122} width={128} delay={0} />
      {!compact && <HeatWave x={px(438)} y={cover ? 122 : 109} width={142} delay={1.6} />}
      <HeatWave x={px(605)} y={cover ? 144 : 130} width={128} delay={.8} />
      <g transform={`scale(${width/1000} 1)`}><path className="mss-summer-wave" d={`M0 ${shoreY}Q85 ${shoreY-14} 170 ${shoreY}T340 ${shoreY}T510 ${shoreY}T680 ${shoreY}T850 ${shoreY}T1000 ${shoreY}`} stroke="#81d8d0" strokeWidth="6" fill="none" opacity=".85"/>
      <path className="mss-summer-wave" style={{ animationDelay: '-1.2s' }} d={`M0 ${shoreY+14}Q105 ${shoreY+2} 210 ${shoreY+14}T420 ${shoreY+14}T630 ${shoreY+14}T840 ${shoreY+14}T1000 ${shoreY+14}`} stroke="#f4f2ba" strokeWidth="5" fill="none" opacity=".75"/></g>
      <g opacity=".72">
        {[[112, shoreY-24],[188, shoreY-18],[828, shoreY-22],[902, shoreY-16]].map(([x,y],i)=><circle key={i} cx={px(x as number)} cy={y as number} r="4.8" fill="#ffe5a1"/>) }
      </g>
    </>
  );
};

const Details = ({ season, cover, compact, width }: { season: AppSeason; cover: boolean; compact: boolean; width?:number }) => {
  if (season === 'autumn') return <AutumnDetails cover={cover} compact={compact} width={width} />;
  if (season === 'winter') return <WinterDetails cover={cover} compact={compact} width={width} />;
  if (season === 'spring') return <SpringDetails cover={cover} compact={compact} width={width} />;
  return <SummerDetails cover={cover} compact={compact} width={width} />;
};

export default function SeasonalDoodle({ season = getAppSeason(), variant = 'title', className = '' }: Props) {
  const cover = variant === 'cover';
  const [enabled, setEnabled] = React.useState(getSeasonalDecorationsEnabled);
  const [compact, setCompact] = React.useState(false);
  const [visible, setVisible] = React.useState(true);
  const rootRef = React.useRef<HTMLDivElement>(null);
  const [sceneWidth,setSceneWidth] = React.useState(1000);
  React.useLayoutEffect(()=>{
    const root=rootRef.current;
    if(!root || !root.closest(".mss-premium-welcome")) return;
    const update=()=>{if(root.clientHeight>0) setSceneWidth(Math.max(330,330*root.clientWidth/root.clientHeight));};
    update();
    const observer=typeof ResizeObserver!=="undefined"?new ResizeObserver(update):null;
    observer?.observe(root);
    window.addEventListener("resize",update);
    return()=>{observer?.disconnect();window.removeEventListener("resize",update);};
  },[]);
  React.useEffect(() => subscribeSeasonalDecorations(setEnabled), []);
  React.useEffect(() => {
    const media = window.matchMedia('(pointer: coarse)');
    const update = () => setCompact(media.matches);
    update();
    media.addEventListener?.('change', update);
    return () => media.removeEventListener?.('change', update);
  }, []);
  React.useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { rootMargin: '80px' });
    observer.observe(root);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={rootRef} className={`mss-seasonal-doodle mss-seasonal-doodle--${variant} mss-seasonal-doodle--${season} ${compact ? 'mss-seasonal-doodle--compact' : ''} ${!enabled ? 'mss-seasonal-doodle--disabled' : ''} ${className}`.trim()}>
      {enabled ? (() => {
        const branch = season === 'winter' ? winterBranch : season === 'spring' ? springBranch : season === 'summer' ? summerBranch : autumnBranch;
        return <>
          <img src={branch} alt="" draggable={false} className="mss-seasonal-corner mss-seasonal-corner--left" />
          <img src={branch} alt="" draggable={false} className="mss-seasonal-corner mss-seasonal-corner--right" />
        </>;
      })() : null}
      {enabled && visible && <svg viewBox={cover ? '0 0 1000 450' : `0 0 ${sceneWidth} 330`} preserveAspectRatio="xMidYMid meet" focusable="false" aria-hidden="true">
        <defs>
          <linearGradient id="mss-bark" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#4a2818"/><stop offset=".48" stopColor="#9c5932"/><stop offset="1" stopColor="#321b12"/></linearGradient>
          <linearGradient id="mss-leaf-bed" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#ffae39" stopOpacity=".6"/><stop offset="1" stopColor="#6c270d" stopOpacity=".15"/></linearGradient>
          <linearGradient id="mss-maple-fill" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#ffe19c"/><stop offset=".33" stopColor="#fc9d30"/><stop offset=".7" stopColor="#d65319"/><stop offset="1" stopColor="#8e2a17"/></linearGradient>
          <radialGradient id="mss-pumpkin-fill"><stop stopColor="#ffb859"/><stop offset=".56" stopColor="#f57b22"/><stop offset="1" stopColor="#ab3c12"/></radialGradient>
          <linearGradient id="mss-snow-fill" x2="0" y2="1"><stop stopColor="#fff"/><stop offset=".55" stopColor="#e3faff"/><stop offset="1" stopColor="#89cdf1"/></linearGradient>
          <linearGradient id="mss-ice-fill" x2="1" y2="1"><stop stopColor="#f6ffff"/><stop offset=".55" stopColor="#a9ecff" stopOpacity=".9"/><stop offset="1" stopColor="#69baf0" stopOpacity=".65"/></linearGradient>
          <linearGradient id="mss-fir-fill" x2="1" y2="1"><stop stopColor="#3a9b9f"/><stop offset=".6" stopColor="#13516c"/><stop offset="1" stopColor="#0a344b"/></linearGradient>
          <radialGradient id="mss-blossom-fill"><stop stopColor="#fff5fc"/><stop offset=".65" stopColor="#ffc4db"/><stop offset="1" stopColor="#e68bb5"/></radialGradient>
          <linearGradient id="mss-summer-leaf"><stop stopColor="#a7d96e"/><stop offset=".55" stopColor="#3fa474"/><stop offset="1" stopColor="#1d5e5b"/></linearGradient>
          <radialGradient id="mss-sun-halo"><stop stopColor="#ffdc7a" stopOpacity=".42"/><stop offset="1" stopColor="#ffc85a" stopOpacity="0"/></radialGradient>
          <radialGradient id="mss-sun-fill"><stop stopColor="#fff7c0"/><stop offset="1" stopColor="#ffb64a"/></radialGradient>
        </defs>
        <Details season={season} cover={cover} compact={compact} width={cover?1000:sceneWidth} />
      </svg>}
      {variant === 'title' && (
        <button
          type="button"
          className={`mss-seasonal-toggle ${enabled ? 'mss-seasonal-toggle--enabled' : ''}`}
          onClick={() => setSeasonalDecorationsEnabled(!enabled)}
          aria-label={enabled ? 'Masquer les décorations saisonnières' : 'Afficher les décorations saisonnières'}
          aria-pressed={enabled}
          title={enabled ? 'Masquer les décorations saisonnières' : 'Afficher les décorations saisonnières'}
        >
          <span aria-hidden="true">✦</span>
        </button>
      )}
    </div>
  );
}
