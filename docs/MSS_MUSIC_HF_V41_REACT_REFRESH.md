# MSS — correctif de développement HMR (base V7(41))

## Diagnostic
Le rapport du 17 décembre 2026 contient `updateReducer`, `useState`, `useWebMusicRecognition`, `NavigationBackgroundMusic`, puis `scheduleRefresh` et `performReactRefresh`. V7(41) ajoute un état `serviceRevision` au hook par rapport à V7(37). Les hooks du module sont inconditionnels dans la version inspectée. Le scénario probable est donc une réutilisation de slots React obsolètes pendant Fast Refresh. Ce scénario n'a pas été reproduit dans un vrai navigateur StackBlitz dans cet environnement.

## Correctif
Le plugin `musicHmrGuard` est actif uniquement en mode `serve`. Pour les six fichiers du composant musical et de ses hooks, il invalide les modules concernés et demande un rechargement complet plutôt qu'une mise à jour incrémentale. Le HMR reste inchangé pour les autres fichiers. Aucune modification du code d'exécution musical, des dépendances, de la configuration Cloudflare, du port Vite, du service worker ou des données.

## Intégration
Copier les fichiers à la racine du projet en conservant leurs chemins. Redémarrer le serveur de développement StackBlitz (ou laisser Vite redémarrer après modification de sa configuration), puis recharger la prévisualisation une fois. Ne pas effacer le stockage. Le rechargement complet en développement peut interrompre une lecture ou une partie non sauvegardée ; il ne se déclenche pas en production.

## Tests
- `node tools/test-music-hmr-guard.mjs` : 32 scénarios HMR simulés et 5 rendus du hook avec variations d'activation et de disponibilité.
- 13 suites `test-music-universal-p*.mjs` réussies ; 5 suites Bandcamp réussies ; `test-topnav-p41-render.mjs` et `guard-mss-music-player.mjs` réussis.
- Deux anciens tests TOPNAV échouent à l'identique avant et après le correctif (contrats textuels obsolètes). Aucun fichier applicatif modifié.
- Build complet et vraie session Fast Refresh non exécutés : dépendances Vite/React du projet non disponibles localement. Les tests utilisent TypeScript global et des doubles de test.
- La reconnaissance AudD réelle n'est pas validée par ce correctif, qui traite uniquement le crash de développement.
