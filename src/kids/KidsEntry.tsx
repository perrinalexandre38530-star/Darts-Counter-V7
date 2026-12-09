import React from 'react';
import './kids-entry.css';
import KidsArt from './KidsArt';

type Variant = 'games' | 'training' | 'profiles';

function copy(lang: string, variant: Variant, profiles: boolean) {
  const fr = lang === 'fr';
  if (profiles) {
    return {
      badge: fr ? 'JEUNES' : 'YOUTH',
      title: fr ? 'PROFILS JUNIOR' : 'JUNIOR PROFILES',
      subtitle: fr ? 'Créer, suivre et faire progresser les petits champions.' : 'Create, track and grow little champions.',
      meta: fr ? ['Progression', 'Récompenses', 'Famille'] : ['Progress', 'Rewards', 'Family'],
      icon: '🐣',
    };
  }
  if (variant === 'training') {
    return {
      badge: 'MSS KIDS',
      title: fr ? 'ACADÉMIE & MINI-JEUX' : 'ACADEMY & MINI GAMES',
      subtitle: fr ? 'Apprendre les fléchettes en s’amusant, à son rythme.' : 'Learn darts while having fun, at your own pace.',
      meta: fr ? ['Académie', 'Mini-jeux', 'Famille'] : ['Academy', 'Mini games', 'Family'],
      icon: '🌈',
    };
  }
  return {
    badge: 'MSS KIDS',
    title: fr ? 'JEUX POUR LES TOUS PETITS' : 'GAMES FOR LITTLE ONES',
    subtitle: fr ? 'Découvrir les fléchettes, jouer en famille et progresser.' : 'Discover darts, play with family and improve.',
    meta: fr ? ['Découverte', 'Aventure', 'Famille'] : ['Discovery', 'Adventure', 'Family'],
    icon: '🧸',
  };
}

export default function KidsEntry({ onClick, lang, profiles = false, variant = 'games', compact = false }: { onClick: () => void; lang: string; profiles?: boolean; variant?: Variant; compact?: boolean }) {
  const c = copy(lang, variant, profiles);
  return (
    <button type="button" onClick={onClick} className={`mss-kids-entry ${compact ? 'is-compact' : ''} is-${variant} ${profiles ? 'is-profiles' : ''}`}>
      <span className="mss-kids-entry__glow" aria-hidden="true" />
      <span className="mss-kids-entry__icon" aria-hidden="true"><KidsArt kind={profiles ? 'profiles' : variant}/></span>
      <span className="mss-kids-entry__body">
        <span className="mss-kids-entry__badge">{c.badge}</span>
        <strong className="mss-kids-entry__title">{c.title}</strong>
        <small className="mss-kids-entry__subtitle">{c.subtitle}</small>
        <span className="mss-kids-entry__meta" aria-hidden="true">{c.meta.map((item) => <span key={item}>{item}</span>)}</span>
      </span>
      <span className="mss-kids-entry__arrow" aria-hidden="true">›</span>
    </button>
  );
}
