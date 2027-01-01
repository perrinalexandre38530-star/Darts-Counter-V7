# MSS — fichiers des fonds de l’Accueil Arcade (V28 / P18 + P19)

## Darts : emplacement exact

**`src/assets/home/arcade/`** contient désormais les 20 véritables fonds Arcade au format WebP.
Pour modifier un fond, remplacer le fichier WebP indiqué par un nouveau WebP du même nom. Conserver les proportions d’origine et relancer Vite ou reconstruire l’application. Le code accepte également une variante locale JPG (prioritaire si déposée), PNG ou JPEG.

Source des fichiers : dépôt historique `perrinalexandre38530-star/Darts-Counter-V5.3`, branche `main`, dossier `public/img/`. L’URL CDN historique déclarée dans V28 était `https://cdn.jsdelivr.net/gh/perrinalexandre38530-star/Darts-Counter-V5.3@main/public/img/`. L'accès direct au CDN a renvoyé HTTP 403 ; les vingt blobs des chemins correspondants ont été récupérés directement via GitHub et chaque SHA Git a été vérifié sur les octets reçus. Aucun fichier manquant, aucun visuel inventé. Il n’a pas été possible de comparer les octets avec une éventuelle version mise en cache sur le CDN.

## Inventaire P19

Les deux variantes de chaque famille restent sélectionnées par la même fonction de hash et les mêmes graines que V28. Conversion WebP qualité 86, méthode 6, profil colorimétrique sRGB, sans redimensionnement, recadrage ou déformation. Les 20 sorties ont été décodées puis contrôlées visuellement. Les fichiers `ticker-records.webp` et `ticker-leaderboard-2.webp` proviennent d’un blob identique dans le dépôt d'origine ; les deux noms restent nécessaires.

Taille cumulée JPEG : 1,745,323 octets. Taille cumulée WebP : 712,510 octets. Gain : 59.2 %. 

| Fichier local (dans src/assets/home/arcade/) | Visuel | Dimensions | JPEG (o) | WebP (o) | SHA Git du JPEG source |
|---|---|---:|---:|---:|---|
| `ticker-global-2.webp` | cible à droite sur fond sombre bleu | 1024×384 | 68157 | 25268 | `a0a6d3838b8c50bf2e2c5d519464c49208887682` |
| `ticker-global.webp` | flammes orange et étincelles | 1024×384 | 119994 | 49342 | `ef39f85eec03b50f2f4a36bb2d3eaed7d1059867` |
| `ticker-leaderboard-2.webp` | trophée enflammé (identique à records) | 1024×384 | 52756 | 19706 | `6801f843e41fa9ee20e26b67238896f5d16b0c68` |
| `ticker-leaderboard.webp` | podium doré 1–2–3 et cible | 1024×384 | 131672 | 60440 | `fe9181615966e9985db04383cd0b75e7850b22b0` |
| `ticker-online-2.webp` | réseau bleu et schéma de tournoi | 1200×450 | 120427 | 23558 | `e5c35104ebb8ea857dd1536b743d9814d53b3ab3` |
| `ticker-online.webp` | cible et carte du monde bleue | 1024×384 | 59006 | 27310 | `82d6e4da802205f6044df1abbfed0eace26967f0` |
| `ticker-records-2.webp` | trophée bleu électrique | 1024×384 | 46372 | 18106 | `3dbdaea4cbbd385e1719e2e0059a360f80e79308` |
| `ticker-records.webp` | trophée enflammé | 1024×384 | 52756 | 19706 | `6801f843e41fa9ee20e26b67238896f5d16b0c68` |
| `ticker-tip-2.webp` | cible inclinée à droite, fond vert très sombre | 1024×384 | 47226 | 17830 | `ae643f966e12a489858697dc4fc835c8e4d47411` |
| `ticker-tip-ads-2.webp` | cible entourée de flammes vertes et orange | 1084×384 | 51909 | 25712 | `9943bc7e8ab00c48030ebea350b7725146b6adb6` |
| `ticker-tip-ads.webp` | tracé de pulsation orange / cible / fléchette | 1200×400 | 61993 | 20090 | `c4e16832cbfe9d8c53c3d3055409555c62ccf44e` |
| `ticker-tip-advice-2.webp` | tunnel de rayons rose et violet | 1200×400 | 158742 | 81390 | `edc89705e4c11565fe0a95da33dfcc5620b28301` |
| `ticker-tip-advice.webp` | tunnel de rayons vert | 1084×384 | 135689 | 63522 | `9310f1fc2e5c6e9007141329d724e71f6f267c10` |
| `ticker-tip-news-2.webp` | cible sur le côté gauche et fléchette en vol | 1084×384 | 72272 | 29116 | `af0ecea5c880bda03dc261d659a1299c7d79d4d5` |
| `ticker-tip-news.webp` | éclairs rose et bleu | 1084×384 | 145245 | 68654 | `1c93ff345c1d6392e10c641ce21a40642b5ee036` |
| `ticker-tip.webp` | cible et impact lumineux dans les nuages | 1024×384 | 71186 | 26578 | `59f24d651a90a0f9510590abc49648421f8f5ef7` |
| `ticker-training-2.webp` | cible blanche et rouge avec fléchette | 1024×384 | 87812 | 34202 | `35626b6502d179de2aff55c5202b3ccdd25f1e56` |
| `ticker-training.webp` | cible bleue et fléchette rouge horizontale | 1024×384 | 97061 | 35664 | `971879943e7fb275e86878d20964e35e6bd9ae26` |
| `ticker-x01-2.webp` | cible cerclée de feu | 1024×384 | 87411 | 36456 | `55e2c289d7f40cf40d246476a11e177846ec5ac0` |
| `ticker-x01.webp` | cible orange à droite, fond noir | 1024×384 | 77637 | 29860 | `5542d1377be34e568ae5b7c8e1ff6fa20c3aaf6c` |

Correspondances : records = records ; X01 local / Killer = x01 ; match online = online ; classement = leaderboard ; entraînement = training ; vue globale = global ; astuces = tip ; conseils = tip-advice ; promo historique = tip-ads ; actualités = tip-news.

Le résolveur `pickTickerImage` de `src/pages/Home.tsx` utilise les vingt noms WebP via les URL locales produites par Vite. Si un fichier et tous ses remplacements locaux sont retirés, le fond décoratif est absent plutôt que d’appeler le CDN. Les titres, KPI, liens, rotation, sélection de variantes, publicités et les autres disciplines ne sont pas modifiés par P19. Le patch comprend également les trois fichiers P18 tels que fournis (différentiel cumulatif depuis V28).

**Attention :** les fonds Arcade ne sont pas les bandeaux de navigation cliquables en bas des cartes. Les vues premium qui masquent les fonds décoratifs continuent de le faire ; remplacer les images ne les rend pas visibles dans ces vues.

## Validation

- P9, P10, P11, P15, P16, P17 : contrats automatisés réussis. P17 vérifie désormais les vingt variantes locales, la stabilité du choix, la disponibilité des deux variantes de chaque catégorie et la priorité JPG/alternative PNG sans accès réseau.
- P12 : échec sur un asset préexistant absent du ZIP V28 (`src/assets/tickers/ticker_tour_horloge.png`), hors périmètre P19.
- TypeScript et compilation Vite bloqués par l’installation des dépendances : `npm ci` reçoit HTTP 403 du registre npm (zustand 5.0.11) ; TypeScript et Vite ne sont donc pas disponibles. Les contrôles préalables de la commande build passent, puis Vite est introuvable.
- Rendu réel non exécuté (dépendances manquantes, fixtures Playwright P11/P15 non configurées). Vérification visuelle des 20 WebP effectuée hors navigateur.

## Autres disciplines

### Pétanque
Source : `src/pages/petanque/PetanqueHome.tsx`.
- `src/assets/tickers/ticker_petanque_actu.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_petanque_actu_2.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_petanque_actu_3.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_petanque_astuce.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_petanque_astuce_2.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_petanque_astuce_3.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_petanque_evenements.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_petanque_evenements_2.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_petanque_evenements_3.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_petanque_nouveaute.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_petanque_nouveaute_2.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_petanque_nouveaute_3.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_petanque_resultats.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_petanque_resultats_2.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_petanque_resultats_3.png` (absent du ZIP : référence seulement)

### Baby-foot
Source : `src/pages/babyfoot/BabyFootHome.tsx`.
- `src/assets/tickers/ticker_babyfoot_actu_1.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_babyfoot_actu_2.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_babyfoot_actu_3.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_babyfoot_events_1.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_babyfoot_events_2.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_babyfoot_events_3.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_babyfoot_new_1.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_babyfoot_new_2.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_babyfoot_new_3.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_babyfoot_results_1.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_babyfoot_results_2.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_babyfoot_results_3.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_babyfoot_tips_1.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_babyfoot_tips_2.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_babyfoot_tips_3.png` (absent du ZIP : référence seulement)

### Ping-pong
Source : `src/pages/pingpong/PingPongHome.tsx`.
- `src/assets/tickers/ticker_pingpong_events_1.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_pingpong_events_2.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_pingpong_events_3.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_pingpong_events_4.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_pingpong_new_1.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_pingpong_new_2.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_pingpong_new_3.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_pingpong_new_4.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_pingpong_news_1.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_pingpong_news_2.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_pingpong_news_3.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_pingpong_news_4.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_pingpong_results_1.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_pingpong_results_2.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_pingpong_results_3.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_pingpong_results_4.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_pingpong_tips_1.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_pingpong_tips_2.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_pingpong_tips_3.png` (absent du ZIP : référence seulement)
- `src/assets/tickers/ticker_pingpong_tips_4.png` (absent du ZIP : référence seulement)

### Football
`src/pages/Home.tsx` → `FOOT_HOME_IMAGES` :
- `src/assets/tickers/foot-01.webp` (absent du ZIP : référence seulement)
- `src/assets/tickers/foot-02.webp` (absent du ZIP : référence seulement)
- `src/assets/tickers/foot-03.webp` (absent du ZIP : référence seulement)
- `src/assets/tickers/foot-04.webp` (absent du ZIP : référence seulement)
- `src/assets/tickers/foot-05.webp` (absent du ZIP : référence seulement)
- `src/assets/tickers/foot-06.webp` (absent du ZIP : référence seulement)
- `src/assets/tickers/foot-07.webp` (absent du ZIP : référence seulement)
- `src/assets/tickers/foot-08.webp` (absent du ZIP : référence seulement)

### Running / activités outdoor
`src/pages/running/RunningHome.tsx`, fonction `tickerSvg` : illustrations SVG construites en code, pas de JPG de fond à remplacer.

### Bandeaux cliquables (distincts des fonds)
`src/components/home/HomeInfoAction.tsx` et `src/lib/tickers.ts` : résolution des images de destination. Les visuels locaux sont dans `src/assets/tickers/`, notamment `ticker_statistics_center_universal.webp`, `ticker_history.png`, `ticker_historique.png`, `ticker_training_center_fr.webp`, `ticker_training_center_en.webp`, `ticker_competitions.png`.
