import React from 'react';
export default function KidsArt({ kind }: { kind: string }) {
 const shapes: Record<string, React.ReactNode> = {
 games: <><circle cx="48" cy="42" r="31" fill="#fff1bb"/><circle cx="48" cy="42" r="23" fill="#e67b77"/><circle cx="48" cy="42" r="15" fill="#83d4bd"/><circle cx="48" cy="42" r="6" fill="#f7c85f"/></>,
 training: <><path d="M16 26 Q35 17 48 30 Q62 17 80 26 V66 Q62 57 48 70 Q34 57 16 66Z" fill="#fff0c4" stroke="#d7a85d" strokeWidth="3"/><path d="M48 30V70 M24 37L39 40 M24 47L39 50 M57 40L72 37 M57 50L72 47" stroke="#b68a65" strokeWidth="3" strokeLinecap="round"/></>,
 profiles: <><circle cx="48" cy="36" r="22" fill="#ffcf80"/><path d="M20 78Q20 51 48 51Q76 51 76 78Z" fill="#89d8ce"/><circle cx="41" cy="35" r="3" fill="#35405a"/><circle cx="55" cy="35" r="3" fill="#35405a"/><path d="M41 44Q48 50 55 44" stroke="#35405a" strokeWidth="3" fill="none"/></>,
 rainbow: <>{['#ef858d','#ffc76b','#79d5aa','#79b8f5'].map((c,i)=><path key={c} d={`M${10+i*8} 69 A${38-i*8} ${38-i*8} 0 0 1 ${86-i*8} 69`} stroke={c} strokeWidth="8" fill="none"/>)}</>,
 treasure: <><rect x="18" y="36" width="60" height="39" rx="8" fill="#d99855"/><path d="M18 45V36Q18 19 48 19Q78 19 78 36V45Z" fill="#f2bd66"/><path d="M18 45H78M33 25V75M63 25V75" stroke="#805344" strokeWidth="5"/><rect x="42" y="40" width="12" height="16" rx="3" fill="#fff0a5"/></>,
 balloons: <>{[[29,31,'#ef858d'],[61,28,'#79b8f5'],[46,49,'#ffc76b']].map(([x,y,c])=><g key={String(c)}><path d={`M${x} ${Number(y)+16}Q${Number(x)+8} 72 48 83`} stroke="#ffedcf" fill="none"/><ellipse cx={x} cy={y} rx="16" ry="21" fill={c}/></g>)}</>,
 dino: <><path d="M9 65Q23 70 30 49Q32 37 52 38L52 22Q55 11 73 18Q88 23 84 39L65 42V67L74 79H57L49 68L43 79H27L30 65Z" fill="#83d4a2"/><circle cx="74" cy="27" r="3" fill="#35405a"/><path d="M32 43L25 32L42 38L44 25L54 38" fill="#ffc76b"/></>,
 numbers: <text x="48" y="60" textAnchor="middle" fontSize="39" fontWeight="900" fill="#fff0a5">123</text>,
 space: <><path d="M48 9Q76 29 62 62H34Q20 29 48 9Z" fill="#e9f4ff"/><circle cx="48" cy="36" r="10" fill="#79b8f5"/><path d="M34 47L22 68H39M62 47L74 68H57" fill="#ef858d"/><path d="M40 64L48 86L56 64" fill="#ffc76b"/></>,
 monsters: <><rect x="16" y="23" width="64" height="52" rx="24" fill="#bba0ef"/><path d="M25 29L20 12L40 25M70 29L77 12L57 25" fill="#bba0ef"/><circle cx="36" cy="44" r="9" fill="white"/><circle cx="60" cy="44" r="9" fill="white"/><circle cx="36" cy="44" r="4" fill="#35405a"/><circle cx="60" cy="44" r="4" fill="#35405a"/><path d="M36 58Q48 69 60 58" stroke="#35405a" strokeWidth="3" fill="none"/></>,
 race: <><path d="M12 61L20 40H34L44 26H65L77 40H85V65H12Z" fill="#ef858d"/><path d="M39 40L47 30H62L71 40Z" fill="#c9edff"/><circle cx="28" cy="66" r="11" fill="#263449" stroke="#fff0c4" strokeWidth="3"/><circle cx="70" cy="66" r="11" fill="#263449" stroke="#fff0c4" strokeWidth="3"/></>,
 };
 return <svg className="mss-kids-art" viewBox="0 0 96 88" aria-hidden="true" focusable="false"><rect x="1" y="1" width="94" height="86" rx="20" fill="#ffffff0c"/><path d="M7 16h10m-5-5v10M79 77h10m-5-5v10" stroke="#ffdf91" strokeWidth="2" strokeLinecap="round"/>{shapes[kind] ?? shapes.games}</svg>;
}
