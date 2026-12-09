# MSS KIDS P6 — mode famille + intégration menus
Base V7(101)(3). Ajout du Mode Famille avec trois activités locales : duo coopératif, course en famille et Mon premier 101 simplifié. Les parties utilisent une saisie supervisée réussite/raté ; le bot junior joue via un bouton dédié et ses résultats restent locaux. Les lancers et réussites du profil junior sont agrégés aux stats existantes ; pas de classement public, pas de synchronisation distante, pas de chat ni de réseau.

L’intégration des cartes MSS KIDS est revue dans les menus : carte enrichie dédiée dans Training et Profiles, et repositionnement plus propre côté Games avec une présence explicite en paysage sur la colonne gauche. Les bannières/tickers visuels définitifs restent à créer ultérieurement.

Limites : le mode famille ne gère pas encore plusieurs profils juniors simultanés, pas de vrai comptage détaillé par points réels sur une cible électronique, pas de PIN parental, pas d’animations ni d’habillage WebP final. Build complet et validation visuelle navigateur/appareils réels à effectuer.

Tests : node --experimental-strip-types tools/test-kids-p1.mjs ; tools/test-kids-p3.mjs ; tools/test-kids-p4.mjs ; tools/test-kids-p5.mjs ; tools/test-kids-p6.mjs.
