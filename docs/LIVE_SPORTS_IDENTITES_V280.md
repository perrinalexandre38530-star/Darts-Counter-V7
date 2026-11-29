# LIVE SPORTS V280 — contestations et palmarès observé

Base : Darts-Counter-V7(4).zip. Patch différentiel ; V278 et V279 déjà présents.

## Installation

1. Extraire le ZIP à la racine du projet.
2. Dans Supabase SQL Editor, sur le même projet et la même branche que V279, ouvrir et exécuter une seule fois `supabase/migrations/20261129211000_sport_identity_disputes_v280.sql`. La transaction est atomique ; `Success. No rows returned` est normal. Ne pas rejouer V278/V279.
3. Redéployer le frontend et les fonctions Cloudflare. Aucune nouvelle clé nécessaire. Les flux partenaires nécessitent toujours les accords et secrets existants.
4. Les opérateurs déjà inscrits par V279 n'ont pas besoin d'une nouvelle inscription.

## Parcours utilisateur et opérateur

- PROFILES > MON PROFIL > Identités sportives officielles > Contestations et signalements. Le demandeur crée d'abord une demande sur son propre ID puis peut contester une demande non vérifiée. Le motif est prédéfini ; aucune pièce privée ni adresse n'est stockée. La présence ou l'identité du titulaire n'est pas révélée.
- Un dossier ouvert par demande, 3 ouvertures par 24 h et 5 ouvertes par compte. Les accès sont exclusivement par RPC authentifiée ; pas d'accès direct aux tables.
- Administration des identités > File des contestations. Seuls les opérateurs V279 habilités peuvent consulter, après contrôle indépendant, clôturer ou classer un dossier. Ils ne peuvent traiter leur propre demande ni une identité qu'ils ont eux-mêmes revendiquée. Une référence de contrôle opaque est requise.
- La décision sur une contestation ne transfère, ne valide et ne révoque jamais l'identité. Si nécessaire, utiliser séparément la file V279 des rattachements, vérifier l'identifiant et le contrôle des comptes, révoquer l'association fautive puis traiter une demande légitime en attente. Si le demandeur est refusé ou révoqué, il devra déposer une nouvelle demande de rattachement. Aucune auto-attribution.
- Les statuts et dates des décisions sont consultables dans le profil et actualisables manuellement. Notifications push/email et workflow de preuves automatisées non inclus.
- Mes résultats officiels : bilan de victoires, 180, finishes, checkouts si présents, historique dépliable, compétitions et finales gagnées observées. Données partielles de DartConnect, DartUP ou DartsAPI associées par identifiant et fournisseur ; pas de titres certifiés déduits d'un nom de tournoi.

## Vérifications

`node tools/test-live-sport-identity-v280.mjs` (fournisseurs simulés, archive mémoire, assertions statiques SQL, transpilation TSX). Les régressions V275, V276, V278, V279 et V254 ont également passé dans l'environnement de préparation. Les anciens tests VM DartConnect partner/details ne résolvent pas `../lib/countryNames` (leur chargeur cherche uniquement dans sportsLive). Pas de build global ni de test réel PostgreSQL, Android ou fournisseurs. Sur un environnement Supabase de test, contrôler avec deux comptes ordinaires et un opérateur distinct : impossibilité de lire le dossier de l'autre, refus des RPC opérateur par les comptes ordinaires, limite et unicité des demandes, refus de l'auto-traitement, absence de mutation du rattachement après clôture, accès révoqué à l'opérateur désactivé. Ne pas utiliser les vrais comptes pour des tests destructifs.

## Connecteurs

Les IDs joueurs partenaires ne sont plus tronqués ; longueur maximale 120 et format compatible avec V278, sinon le score peut être conservé sans ID si les joueurs sont distinguables autrement. Homonymes avec deux IDs différents acceptés ; même ID pour deux côtés rejeté par les flux partenaires et l'archive. DartsAPI ne complète plus le score d'un côté en prenant un autre ID portant le même nom. Les résultats de même nom sans ID restent ambigus. Les anciennes données rejetées ou tronquées ne sont pas automatiquement corrigées ; relancer une collecte autorisée pour les récupérer. Aucun nouveau fournisseur externe raccordé. Les chantiers agenda personnel, Awena, statistiques autres sports et preuves automatiques restent à réaliser.
