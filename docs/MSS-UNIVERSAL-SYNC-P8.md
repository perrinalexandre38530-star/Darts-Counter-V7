# MSS Universal Sync P8 — reprise Darts (lot 1)

Référence exacte : Darts-Counter-V7(116).zip. Patch partiel, uniquement les fichiers créés/modifiés.

## Installation
1. Sauvegarder localement chaque appareil avant toute migration.
2. Dans Supabase SQL Editor (projet existant), exécuter `supabase/migrations/20261209213000_darts_resume_sync_p8.sql`. Conserver P1/P2/P4/P6/P7. Aucun changement de plan, R2 ou NAS.
3. Copier les fichiers du patch dans le projet à leur emplacement, construire et redéployer. Actualiser tous les appareils.
4. Sur PC, connecter le compte, lancer CHASE (ou 5 VIES, HALVE-IT, SPLIT SCORE), saisir une volée, retourner à la configuration. Attendre la confirmation de synchronisation sur la carte de reprise. Sur le téléphone connecté au même compte, ouvrir le même mode. Reprendre et vérifier la configuration, les joueurs, scores, volées et joueur actif. Ne pas jouer simultanément la même partie sur les deux appareils.
5. Vérifier également l'abandon explicite (sur l'autre appareil, la carte de reprise doit disparaître), le mode avion et le retour réseau. Pour un conflit, conserver la version souhaitée dans la carte de reprise ; le choix est revalidé avant la mise à jour.

## Architecture
- Slots privés par compte et mode (`darts_resume_p8`), dans `account_sync_documents` existante (RLS déjà présente).
- Configuration et snapshot exact sont transférés ensemble, jamais intégrés aux statistiques History V4. Les parties terminées restent P6.
- Comparaison avec la dernière valeur acquittée (SHA-256), écriture CAS (`client_updated_at` + `updated_at`), refus des révisions anciennes côté SQL. Les modifications concurrentes ambiguës restent sur les deux supports tant que l'utilisateur n'a pas choisi. L'absence seule ne supprime rien. Une suppression explicite d'un brouillon identifié crée un marqueur.
- Pas d'application distante sur une partie ouverte dans l'onglet. Contrôle du compte et de la valeur locale après les opérations asynchrones. Le scope local de l'écran de jeu est fixé au montage. Lors d'un pull, contrôle d'une clôture déjà connue de P6 et écriture d'un marqueur au lieu de rouvrir le match. Au clic Reprendre, contrôle de l'historique canonique local.
- Réutilisation du websocket et du cycle de rafraîchissement existants ; debounce de 3,5 s, comparaison des révisions pour le polling de secours. Ce n'est pas du transfert de chaque fléchette en direct. Temporisation sur erreurs et quotas. Aucune retransmission pour un snapshot strictement identique.
- Limites logiques SQL : 640 Kio par document (incluant l'enveloppe et la marge), 2,5 Mio par compte, 32 Mio global. Les données volumineuses ou refusées restent locales. Les images inline et champs secrets reconnus ne sont pas publiés. Ces plafonds ne garantissent pas la gratuité de l'ensemble de Supabase (trafic, autres modules, etc.).

## Validation effectuée
- Tests P1 à P8 réussis, V141/V221/V222 réussis.
- TypeScript strict isolé des trois modules P8 ; transpilation des fichiers TSX et du coordinateur via test P8.
- Migration SQL non exécutée ici sur la base de production ; build complet et essais réels PC/mobile non effectués.

## Limites / suite P8
- Un seul slot par mode, comme avant. Seulement quatre modes Darts dédiés. Les autres checkpoints History V4 (dont X01 et son checkpoint critique), les sessions en cours des autres sports, les configurations autonomes/presets, les brouillons non attribués, la migration automatique de toutes les archives et le journal séparé des résultats finaux en attente ne sont pas couverts par ce lot.
- Les conflits de deux snapshots complets ne peuvent pas être fusionnés sans altérer la logique du jeu. L'arbitrage manuel est volontaire. Pas de verrou distribué entre onglets/appareils, pas de contrôle à distance d'une partie ouverte. Une résolution explicite remplace le snapshot perdant ; sauvegarder au préalable si les deux parties sont à conserver.
- L'envoi concerne le snapshot entier du slot modifié, pas un delta fléchette par fléchette. Une interruption réseau, un quota ou une fermeture avant l'envoi peut laisser la dernière modification en attente ; elle reste sur l'appareil source. Les règles de péremption locale existantes (180 jours) restent en place. La base d'acquittement est locale : deux anciennes versions divergentes sans acquittement doivent être arbitrées.
