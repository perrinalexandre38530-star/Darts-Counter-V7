# MSS Bowling P5 — Play / History / Stats (28 décembre 2026)

Base exacte : Darts-Counter-V7(12).zip — SHA-256 `3b6786e022fbf60431e7bdda886ad8ae3178d0ea18d7c8114ca0cb67d06d1af7`. Patch différentiel à extraire à la racine du dépôt en écrasant les mêmes chemins. Pas de suppression ni déploiement.

## Contrats

- Configuration P4.3 maintenue : profils, avatars, sélection et équipes DARTS. Play réutilise GameplayLayout (X01PlayV3), ses BackDot/InfoDot, panneau JOUEURS et ses slots actifs. Saisie 0–9/X///F spécifique au Ten-pin, validation immédiate par le moteur, annulation du dernier lancer pendant la partie.
- Une partie = un identifiant unique. Toute saisie et annulation est enregistrée via History.upsertInProgressCheckpoint puis relue; un échec bloque la saisie jusqu'au rechargement. Fin : checkpoint terminal puis pushHistory natif avec confirmation réelle. Une fin non confirmée reste à reprendre; un résultat enregistré n'est plus modifiable via Undo (pas de réouverture d'un résultat définitif).
- History V4 : écriture canonique locale (y compris sous le verrou incident V12), payload compressé et état de reprise. Reprise depuis Historique > En cours, détail en lecture seule. Pas de réinitialisation ni d'import silencieux de l'ancienne clé P4 : bouton d'import explicite, suppression après confirmation.
- Mode exact bowling_tenpin distinct de bowling (Darts). Scoreboard dix frames et bonus, classement par score cumulé des équipes (ex aequo), joueurs, stats strikes/spares/quilles/fautes, journal et agrégation des parties terminées. Les victoires ex aequo sont comptées comme victoires partagées, pas de victoire solo. Scores sans bonus acquis non projetés.
- Conservation du pipeline de monétisation; aucun SDK, consentement, configuration de publicité, moteur de scoring P3 ni règle de sélection P4.2 modifiés. Le keypad est spécialisé, pas de réutilisation de la logique de saisie de fléchettes.

## Vérification

PASS Node 24 : P1/P2 catalogue, P3 (7 groupes, 241 séquences valides et 90 invalides de 10e frame, 5 000 parties contre oracle indépendant), P4.2 équipes, P4.3 contrats de menus, P5 (sessions indépendantes, sérialisation à chaque lancer, undo, score 300/80, 252 lancers sur 12 joueurs, codec compact, égalités et agrégations, séparation Darts, contrats de routes), monétisation RC.
Le garde-fou navigation-performance échoue sur la chaîne de traduction FR déjà absente du ZIP de base, vérifiée dans le fichier original. Build : garde-fous existants OK jusqu'à vite absent. Typecheck bloqué par node_modules/typescript absent. Pas de test navigateur/appareil ni de test IndexedDB réel; les tests moteur, adaptateur et codec sont exécutés, les contrats UI/persistance/navigation sont des assertions de source. Synchronisation multi-appareils non validée.

## Vérification manuelle indispensable
1. Ouvrir Bowling > Jeux > Partie rapide > Ten-pin > choisir 2 profils. Lancer X, puis 4 et 5. Sortir et ouvrir une autre partie. L'historique Bowling doit afficher les deux, individuellement, avec leur état et leurs joueurs.
2. Reprendre la première, actualiser la page, annuler le dernier lancer. Vérifier frame, joueur actif, scores, bonus et reprise exacte; essayer un lancer dépassant les quilles restantes (bouton désactivé).
3. Terminer un 2v2 et contrôler scoreboard 10, boules bonus, totaux cumulés des 2 équipes, égalités, classement, stats et journal. Après fermeture/réouverture, une seule fiche terminée, aucun bouton Reprendre.
4. Stats Bowling : vérifier le nombre de parties, moyenne, record et progression du profil. Dans Darts, ouvrir le mode Bowling de fléchettes : historique, stats, configuration et navigation d'origine indépendants.
5. Faire pivoter le téléphone en jeu et vérifier les commandes à 360x640 et 844x390 ainsi que les marges système; vérifier que le keypad n'est pas masqué et que le panneau joueurs reste lisible. Vérifier la publicité après persistance selon les droits et consentements existants.
