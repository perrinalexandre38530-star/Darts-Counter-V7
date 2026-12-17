# Music Connect P20-V42 — validation réelle et secours Windows

Base exclusive : Darts-Counter-V7(42).zip. Aucun changement de configuration Cloudflare, quotas, clés, données, autres menus, Android/Windows natif ou ordre des hooks globaux.

## Constat 17 décembre 2026
- V7(42) contient déjà `redirect:'manual'` et le diagnostic P19-V37, ainsi que le garde-fou HMR.
- Les fichiers `functions/api/music/recognize.ts` et `functions/api/music/desktop-download.ts` lus sur GitHub main contiennent encore `redirect:'error'`, sans constante REVISION. Les endpoints publics répondent respectivement `{"enabled":true,"provider":"AudD","status":"ready"}` et `{"available":false,"status":"unavailable"}`. Ces réponses ne prouvent pas le déploiement P19.
- La publication GitHub `mss-desktop-v0.2.3` contient réellement `MSS-Desktop-Windows-x64.exe` (2640481 octets), pilote non signé.

## Modifications
- Les deux fonctions serveur portent la révision P20-V42 et conservent le blocage des redirections, les protections et les quotas existants.
- Test AudD explicite depuis le centre de contrôle : une analyse du fichier de référence documenté par AudD via URL fixe. Le POST exige même origine, IP Cloudflare, marqueur exact, quotas D1 et clé serveur. Aucune URL client acceptée, pas de capture, pas de nouvelle clé, pas de retry payant. Ce test contrôle l'accès fournisseur, pas la capture du navigateur. Le résultat ne modifie jamais la topnav du lecteur actuel.
- Indication d'un serveur non encore à P20-V42, même si `ready`.
- Secours téléchargement du pilote Windows 0.2.3 connu et vérifié si la découverte automatique est indisponible. Pas de remplacement de l'installateur dynamique ni de proposition de mise à jour rétrograde.

## Test après déploiement habituel
1. Intégrer le ZIP depuis V7(42), déployer la page et les Pages Functions du même commit. Le GET public `/api/music/recognize` doit contenir `revision: P20-V42` et, si service actif, `sampleTest: true`. Le GET `/api/music/desktop-download` doit aussi indiquer P20-V42.
2. Dans le centre de contrôle MSS, ouvrir Music Connect Web puis Diagnostic réel AudD, cliquer sur Tester AudD (1 analyse). Un résultat reconnu valide la connexion AudD, un refus montre le code ou l'étape. Ne pas répéter en boucle.
3. Si le test serveur passe, lancer une musique et activer Détecter maintenant ou Automatique, sélectionner son onglet Chrome avec audio. Vérifier la topnav et le changement de morceau. L'autorisation du navigateur reste obligatoire. La version native peut lire les métadonnées système sans AudD.

## Vérifications locales
- 13 suites Universal P1–P19, test P20, HMR (32 cas), 5 suites Bandcamp, garde-fou musique, rendu simulé topnav, 1476 géométries, tests comptes musicaux : OK.
- 2 anciens tests TOPNAV échouent sur des expressions littérales déjà absentes de la base V7(42) (conteneur de contrôle et ancien montage Bandcamp). Non modifiés.
- TypeScript strict des deux fonctions serveur : OK ; syntaxe TSX ciblée : OK.
- Pas de build Vite complet (dépendances non installées), pas de test réel du fournisseur via clé privée, ni de compilation/rendu natif. Aucun déploiement effectué. Aucune reconnaissance payante déclenchée.
