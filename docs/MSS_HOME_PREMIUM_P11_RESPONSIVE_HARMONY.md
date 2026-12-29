# MSS HOME P11 — Responsive Harmony (29/12/2026)

Référence exclusive : Darts-Counter-V7(1)(6).zip, RC22, SHA-256
59ab714453f456816f2ec4243ba20ad86ec0f58fc7e5144b0ca9a258412fccf6.
Copie isolée (mission/branche logique mss/home-premium-p11), sans push ni déploiement.

## Audit et correction
P10 est présent ; la branche compacte affectait tout le solde de hauteur à
deux cellules 42/58, utilisait FitPanel (mise à l'échelle de cartes complètes)
et un rail de 48 px avec boutons de 42 px. Le header était fixé par 15dvh.
La mesure AdMob retranchait 82 px au bas même quand la navigation était latérale.

P11 conserve la détection P10 sur tous les sports et la branche PC/TV/portrait.
La grille compacte possède quatre cellules égales, une hauteur de header liée
à la boîte utile (23 %, bornée), un rail adaptation hauteur, et un seul
emplacement publicitaire existant de 58 px minimum. Sur les écrans très courts
(hauteur utile <=335 px et largeur >=445 px), Live Sports et la publicité
partagent une ligne afin de préserver les quatre blocs et la largeur
publicitaire >=300 px ; ailleurs ils sont empilés. L'emplacement disparaît
si le composant d'annonce n'est pas rendu. Le calcul du rectangle natif
n'exclut plus fictivement le bas sur ce seul accueil P11. Aucun changement de
consentement, éligibilité, unités, fréquence, ni politique AdMob/AdSense.

Le profil P10 utilise quatre KPI sur une ligne, avec avatar et action en
haut. Les vrais tickers de modes sont affichés par groupes de trois au maximum,
avec routes existantes et images contenues. Les vraies cartes d'informations
sont séparées entre deux cellules et un seul curseur de rotation ;
priorité au KPI / ticker statistiques existant à gauche, aux conseils ou
événements à droite. Les sports sans conseil ont leurs infos/commandes
existantes ou un raccourci Jeux. Aucun contenu statistique fictif.
Pas de FitPanel sur mobile ; les cartes héritées très denses peuvent défiler
dans leur propre cellule et les résumés ont un dialogue de détail.
Aucun défilement global prévu. Aucun asset, moteur, historique ou compétition
modifié. Pas de changement de la logique de navigation globale ni d'Awena.

## Vérifications réellement effectuées
- P1 : PASS (11 pages, 13 disciplines, 169 contrôles d'isolation).
- P3 : PASS (contrats source).
- P9 : PASS (304 résolutions de routes).
- P10/P11 : PASS (contrats source, 81 combinaisons de tailles de pools,
  80 budgets théoriques : 568x320, 640x360, 844x390, 915x412, 1024x500 ;
  barres ouvertes/fermées, avec/sans annonce et insets de 0/8 px).
- test-monetization-regression.mjs : PASS.
- P2 : échec historique déjà présent dans le ZIP source (attend 2
  HomeHousePromo, la référence en contient 1).
- npm ci --offline : ENOTCACHED ; npm ci réseau : E403 registry npm.
- npm run typecheck : bloqué parce que node_modules/typescript absent.
- npm run build : garde catalogue thèmes 110/110, musique, backup V169,
  cloud V148, verrou stats/history W9 et démarrage cloud PASS, puis Vite absent.
- Test Chromium : tenté avec Playwright installé, impossible car le lanceur
  /usr/bin/chromium pointe vers un binaire inexistant, exit 127.
  Les budgets ne sont PAS des mesures DOM. Le rendu HTML/React de l'app,
  Android WebView physique, PC/TV/portrait et publicité native réelle
  restent à valider après installation des dépendances.
- Test reproductible inclus :
  P11_PLAYWRIGHT=/chemin/vers/playwright/index.mjs P11_CHROMIUM=/chemin/vers/chromium node tools/test-home-premium-p11.mjs
  Il vérifie 40 dispositions DOM de fixture (5 dimensions × 4 états des barres
  × avec/sans publicité), puis il faut tester l'application réelle.
  Le script P10 redirige son test de géométrie vers P11.

Aucune suppression. ZIP différentiel à extraire à la racine exacte de V7(1)(6).
