# Challenge Online P8 — matchs multijoueurs contextuels

Base : `Darts-Counter-V7(21).zip`. Patch différentiel (ne contient aucun actif ni fichier inchangé).

## Installation

1. Extraire ce ZIP à la racine du dépôt, en remplaçant les fichiers correspondants.
2. Appliquer la migration D1 idempotente sur `multisports-challenge` :
   ```powershell
   npx wrangler d1 execute multisports-challenge --remote --file=./cloudflare/challenge-online-p8.sql
   ```
3. Vérifier la réussite de Wrangler, puis déployer ensemble le frontend et les fonctions Pages (commit/push habituels si le déploiement Git est configuré).

La migration ajoute trois tables et cinq index explicites, sans modifier ni supprimer les anciens classements, tentatives ou notifications. Le schéma d'installation complète est également actualisé. Aucune nouvelle liaison R2 ou Supabase n'est requise.

## Navigation et modes

CHALLENGE ONLINE → nouvel onglet MATCHS (ou sélection du challenge multijoueur dans la VITRINE) : MES SALLES / CRÉER / RÉSULTATS. Les cinq jeux contextuels sont pris en charge : Duel des architectes, Copie conforme, Relais parfait, Guerre des territoires, Revanche. Les 49 challenges indépendants conservent leur système P1–P7.

- **Salle privée** : création, code d'invitation à transmettre, 2 à 8 joueurs authentifiés. Les pseudonymes de salle sont choisis par chacun et visibles uniquement aux membres. La liste MES SALLES est persistante et accessible depuis un autre appareil. Le serveur fixe les places et l'ordre, refuse les lancers hors tour et les requêtes obsolètes, et recalcule le journal commun. Un joueur peut quitter le lobby avant le lancement ; une partie en cours peut être abandonnée. Seul l'auteur du dernier lancer peut le retirer avant le lancer suivant et avant la fin. Une partie terminée est figée.
- **Architectes** : chaque participant choisit trois secteurs simples pour le joueur suivant dans l'ordre des places (cyclique). L'hôte ne peut démarrer qu'une fois tous les contrats reçus. Les cibles sont figées pour le match. Pour rejouer le format, les adversaires choisissent à nouveau leurs contrats.
- **Relais** : une seule équipe coopérative, comme dans le moteur existant. Les objectifs validés alternent entre équipiers ; un échec conserve l'objectif et le joueur. Les totaux d'équipe ne sont pas multipliés par le nombre de participants. Les contributions individuelles sont calculées sur les impacts propres à chaque place.
- **Copie conforme / territoires / revanche** : mêmes barèmes que les moteurs existants, journal partagé dans l'ordre. La référence à reproduire, la propriété/protection des secteurs ou les primes de revanche sont affichées. L'intention d'un MISS en revanche est enregistrée.
- **Saisie** : grand/petit simple, double, triple, 1/2 BULL (25 vert), BULL (50 rouge), MISS orange. Le dernier lancer est corrigeable dans la limite décrite ci-dessus. Actualisation automatique en salle toutes les 12 secondes quand la page est visible, plus actualisation manuelle. Ce n'est pas une connexion WebSocket ni une synchronisation instantanée.

## Vitrine et comparaison

En fin de partie locale, le bouton PUBLIER LE MATCH ONLINE permet de publier explicitement le résultat complet (2–8 humains, compte lié). Les identités locales des autres participants ne sont jamais envoyées : les impacts utilisent uniquement des places anonymes. Le serveur valide l'ordre, les impacts, le règlement et la fin. Après un match en salle, seul l'hôte publie volontairement le résultat anonymisé. Les deux sources sont séparées (salle authentifiée et partie locale déclarée). Le pseudonyme du publieur est public ; les autres participants restent anonymes. L'auteur peut retirer sa publication depuis la fiche.

Les cinq modes ont une clé versionnée `context-v1-…` comprenant les paramètres utiles, le nombre de participants et, pour les architectes, les contrats ordonnés. RÉSULTATS : consulter une partie, filtrer par même règlement, comparer deux matchs de la même origine et préparer une nouvelle salle selon le format. Le Relais parfait dispose d'un classement des tentatives par total croissant de fléchettes à règlement et origine identiques (pas un classement nominatif des équipes). Les quatre modes adverses proposent les rangs dans la partie et la comparaison de matchs, pas un classement individuel mondial artificiel : un score dépend de la prestation des adversaires. Les résultats contextuels ne sont pas insérés dans `challenge_best_scores`. Les filtres par pays/périodes, le flux d'activité et les notifications push des salles contextuelles ne sont pas raccordés dans ce patch. Les invitations des salles se font par code, indépendamment des invitations sur record du P3.

Le serveur vérifie l'authentification, les places et le calcul, mais ne peut pas prouver la réalité d'un lancer manuel. Les parties locales avec bots ou plus de huit participants restent jouables localement ; elles ne sont pas publiables via P8. Limites techniques : 2–8 joueurs, 1–20 volées/objectifs, 1 200 impacts par journal, 12 salles actives créées par compte. Une salle expire après 30 jours sans mutation ; le nettoyage des salles expirées est opportuniste et borné lors de la création d'une salle. Les rapports publics persistent jusqu'au retrait par l'auteur. L'intégration de ces nouvelles tables dans une purge globale de compte multi-services reste à vérifier (pas de nouvelle procédure de suppression de compte dans P8).

## Contrôles effectués

`node --experimental-strip-types tools/test-challenge-online-p8.mjs`

Tests du moteur et de la route Pages réelle avec D1 émulé par SQLite et authentification simulée : cinq jeux, 2/3/8 participants, clés, fin, invalidité des journaux, accès aux salles, invitation par code, départ, assignations, ordre des lancers, révisions, correction du dernier lancer, anonymisation, publication idempotente, séparation des sources, tri du relais, retrait et migration rejouée. Non-régression P3 à P7, 39 moteurs Arcade et TRIPLE IMPACT. Optimisation du calcul des trois impacts adverses : comparaison à la version originale du moteur sur 150 journaux générés, résultats identiques. Vérification TypeScript stricte des nouveaux modules purs et contrôle syntaxique TSX des écrans touchés. Correction de cinq diagnostics TypeScript existants dans `challengeTripleImpact.ts` liés aux accès indexés.

Le build Vite complet, les tests visuels sur téléphone/tablette/TV et le fonctionnement avec la vraie infrastructure Cloudflare et deux comptes réels restent à valider après installation.
