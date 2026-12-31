# MSS — fichiers des fonds de l'Accueil Arcade (V21 / P17)

## Darts
Source : `src/pages/Home.tsx`, constantes `IMG_BASE`, `TICKER_IMAGES`, fonction `pickTickerImage` et sélecteurs `pickStatsBackgroundForTicker` / `tipBgKey`.
Le V21 ne contient **aucun** de ces JPEG dans `public/img/`. Ils sont déclarés dans le dépôt historique distant, chemin `public/img/`, via :
`https://cdn.jsdelivr.net/gh/perrinalexandre38530-star/Darts-Counter-V5.3@main/public/img/`
Cette URL est issue du code : disponibilité et contenu du dépôt distant non vérifiés. Les variantes sont sélectionnées par hash du profil/du slide, et pour les conseils par index.

| Catégorie | Fichier 1 | Fichier 2 |
|---|---|---|
| Records | ticker-records.jpg | ticker-records-2.jpg |
| X01 local / Killer | ticker-x01.jpg | ticker-x01-2.jpg |
| Dernier match online | ticker-online.jpg | ticker-online-2.jpg |
| Classement | ticker-leaderboard.jpg | ticker-leaderboard-2.jpg |
| Training | ticker-training.jpg | ticker-training-2.jpg |
| Vue globale / profil | ticker-global.jpg | ticker-global-2.jpg |
| Astuce du jour | ticker-tip.jpg | ticker-tip-2.jpg |
| Conseils (dont TRAINING CONSEILLÉ) | ticker-tip-advice.jpg | ticker-tip-advice-2.jpg |
| Ancienne catégorie promo | ticker-tip-ads.jpg | ticker-tip-ads-2.jpg |
| Actualités / nouveautés | ticker-tip-news.jpg | ticker-tip-news-2.jpg |

Pour modifier ces images sans changer le CDN, déposer les fichiers dans **`src/assets/home/arcade/`**. Nom identique, ou même nom sans extension + `.webp`, `.png`, `.jpeg`. Exemple : `src/assets/home/arcade/ticker-tip-advice.webp` et `src/assets/home/arcade/ticker-tip-advice-2.webp`. La variante locale est prioritaire au build ; les variantes manquantes gardent l'URL CDN. Aucun média externe récupéré ni remplacé par le patch.

Les nouveaux blocs portrait/PC premium masquent volontairement les fonds décoratifs ; les actions utilisent des tickers différents, de véritables bandeaux de navigation. Le changement de fond ne modifie pas ces bandeaux, et reste visible dans les vues qui conservent le fond (notamment TV/legacy lorsque applicable).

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
