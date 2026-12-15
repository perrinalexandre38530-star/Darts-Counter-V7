# MSS MUSIC P16.6 — Bandcamp, robustesse et progression
Base : Darts-Counter-V7(7).zip (P16.5 présent).

- Le flux audio officiel reste direct, sans proxy média ni persistance du mot de passe.
- Délai de 20 secondes pour une lecture bloquée au démarrage ou en buffering ; les événements obsolètes et promesses tardives sont ignorés.
- Nouvelle tentative manuelle avec une URL d'authentification fraîche ; reprise à la dernière seconde connue lorsque les métadonnées permettent de repositionner le flux.
- Progression/durée dans le centre de contrôle uniquement ; déplacement disponible si le média annonce une plage navigable.
- Erreurs différenciées : autoplay, délai, réseau, format/accès au flux, autre erreur média.
- Arrêt et changement de titre effacent les anciennes métadonnées et annulent les minuteries. Awena ne doit pas déclencher de timeout pendant une interruption voulue.
- Pas de changement du header, de YouTube, de Plexamp, de Deezer ni du relais Bandcamp.

## Tests
`node tools/test-bandcamp-resilience-p166.mjs` (TypeScript installé)
`node tools/test-bandcamp-playback-p165.mjs`
`node --experimental-strip-types tools/test-bandcamp-collection-p164.mjs`
`node --experimental-strip-types tools/test-bandcamp-relay-p163.mjs`
`node tools/test-topnav-p41-render.mjs`
`node tools/guard-mss-music-player.mjs`

Tests audio et API simulés ; aucun test sur compte Bandcamp réel ni build Vite complet. Le navigateur doit prendre en charge le flux direct et la lecture à partir d'une plage. Aucun changement de Pages Functions dans ce patch.
