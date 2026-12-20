# Perfect Segments P10 — référence Darts-Counter-V7(82).zip

Installation : extraire à la racine du projet en remplaçant seulement les fichiers du ZIP.
Aucune migration destructrice, aucune réécriture des parties, des profils ou des compteurs.
App.tsx, main.tsx, package.json et les autres patchs ne sont pas modifiés.

## Données lues
- History V4 (parties terminées, payload détaillé, provenance exacte, identifiants historiques).
- Sessions Training détaillées et archive IndexedDB account-scoped, incluant les exercices du centre et les séances indépendantes de History.
- Le profil est résolu via identifiant, liens explicites et alias validés par MSS. Aucune fusion automatique par nom.
- Les copies d'une même séance reliées par ID de match/session ne sont pas additionnées. History reste prioritaire par participant lorsqu'il contient des volées exactes.
- Les écrans collection, Training collection/points faibles et Awena Academy partagent cette lecture.
- Les notifications existantes de sauvegarde/synchronisation déclenchent un nouveau calcul.

Seules les volées complètes de trois impacts identiques et réellement renseignés valident un segment. Les totaux seuls, fléchettes synthétiques, bots, tours incomplets et journaux sans frontières de volées fiables ne sont pas convertis en réussites. Les entrées historiques perdues ne sont pas recréées. Le filtre dartset n'attribue pas un set absent à un favori actuel.

## Vérification
Les cinq suites Perfect Segments d'origine et test-perfect-segments-history-v82.ts passent sur Node 24 (résolution des imports TypeScript sans extension via un loader local de test).
Le test P10 valide notamment trois S20 x3 provenant de History et de Training, avec copie miroir non comptée deux fois, anciennes identités, doubles/triples et exclusion des totaux seuls.

À vérifier sur l'application avec les données réelles : PROFILS > PERFECT SEGMENTS, sélectionner le profil, Tous modes / Tous dartsets, actualiser. La présence et le nombre exact des volées réelles de l'utilisateur ne peuvent pas être vérifiés à partir du ZIP de code seul.
