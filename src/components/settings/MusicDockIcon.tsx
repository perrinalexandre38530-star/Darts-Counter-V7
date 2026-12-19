import * as React from 'react';
export type MusicDockIconName = 'music'|'sound'|'mute'|'stop'|'expand'|'reduce'|'volume'|'previous'|'next'|'play'|'pause'|'queue';
export default function MusicDockIcon({name,size=20}:{name:MusicDockIconName;size?:number}) {
  const paths:Record<MusicDockIconName,React.ReactNode>={
    music:<><path d="M9 18V5l11-2v13"/><ellipse cx="6" cy="18" rx="3" ry="2.5"/><ellipse cx="17" cy="16" rx="3" ry="2.5"/></>,
    sound:<><path d="M11 5 6 9H3v6h3l5 4zM15 9a4 4 0 0 1 0 6M18 5a9 9 0 0 1 0 14"/></>,
    mute:<><path d="M11 5 6 9H3v6h3l5 4zM16 9l6 6m0-6-6 6"/></>,
    stop:<rect x="6" y="6" width="12" height="12" rx="2"/>,
    expand:<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6m0 6 7-7"/>,
    reduce:<path d="M20 4l-7 7m0-6v6h6M4 20l7-7m0 6v-6H5"/>,
    volume:<><path d="M5 3v18M12 3v18M19 3v18"/><rect x="2.5" y="7" width="5" height="4" rx="1" fill="var(--mss-music-button-bg,#111520)"/><rect x="9.5" y="14" width="5" height="4" rx="1" fill="var(--mss-music-button-bg,#111520)"/><rect x="16.5" y="5" width="5" height="4" rx="1" fill="var(--mss-music-button-bg,#111520)"/></>,
    previous:<path d="M6 5v14m13-14L9 12l10 7z"/>,next:<path d="M18 5v14M5 5l10 7-10 7z"/>,
    play:<path d="m8 5 12 7-12 7z"/>,pause:<><path d="M9 5v14M15 5v14"/></>,queue:<path d="M4 6h16M4 12h16M4 18h10"/>,
  };
  return <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}
