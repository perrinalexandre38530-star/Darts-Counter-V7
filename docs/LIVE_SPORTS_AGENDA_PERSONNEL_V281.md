# MSS LIVE SPORTS V281 — agenda personnel et collecte calendrier

Base : Darts-Counter-V7(7).zip. Patch différentiel, sans migration Supabase nouvelle.

## Installation
1. Extraire les fichiers à la racine du projet en conservant les chemins.
2. Conserver les migrations V278/V279/V280 déjà appliquées et les habilitations existantes.
3. Reconstruire/déployer le frontend et les fonctions Cloudflare ensemble (l'URL overview passe à v=19 pour éviter de réutiliser l'ancienne réponse HTTP).

## Utilisation
Dans Agenda (portrait ou paysage), activer « Mes matchs officiels ». Ce filtre affiche uniquement les rencontres annoncées de fléchettes pour lesquelles un participant possède le même identifiant fournisseur que l'une des identités vérifiées du compte connecté. DartConnect, DartUP et DartsAPI sont pris en charge. Désactiver le filtre pour retrouver les activités et les événements habituels. Les rencontres restent en lecture seule, sans création de réservation ou d'inscription. Une date sans heure reste à confirmer. Les agendas de club ne sont pas modifiés.

Le filtre ne stocke pas les identités en local, les relit à l'ouverture, au retour au premier plan et toutes les deux minutes si l'écran est visible. Les réponses périmées d'un compte précédent sont ignorées ; une erreur ou une déconnexion vide la liste personnelle. L'identité reste validée par les RPC existantes, jamais par un nom. Les horaires et la participation sont ceux annoncés par les fournisseurs, pas une garantie de présence.

## Collecte et cache
- La phase calendrier Darts ne se limite plus aux 60 premiers matchs du flux rapide. Elle reste soumise aux limites des fournisseurs et du stockage central (50 000 entrées).
- Le cache R2 distingue une collecte calendrier d'une simple mise à jour d'archives, avec réutilisation de la collecte calendrier pendant trois heures.
- Les clés de rencontre incluent le fournisseur et l'ID fiable ; sinon elles utilisent les participants et leur ID lorsque disponible, la compétition, le tour et l'heure. Pas de rapprochement personnel sur le nom.
- Un résultat complet portant le même identifiant de rencontre non ambigu retire la rencontre du calendrier ; les anciens IDs de secours DartUP numériques ne permettent pas toujours ce rapprochement. Les matchs partenaires annulés, reportés ou terminés explicitement et les participants incohérents sont filtrés à l'ingestion. Une ancienne annulation non publiée ne peut pas être détectée avec certitude.
- Le profil affiche le suivi des dernières décisions connues ; il s'agit d'un récapitulatif après actualisation, pas de push.

## Vérification
Exécuter `node --experimental-strip-types tools/test-live-personal-agenda-v281.mjs` et `node tools/test-live-personal-agenda-route-v281.mjs` (TypeScript installé). Puis tests de régression V274, V275, V276, V278, V279 et V280.

Les tests du fournisseur sont simulés, aucune connexion partenaire réelle n'a été vérifiée. Le build complet et l'affichage Android restent à vérifier. Aucun nouveau fournisseur, notification push, comparatif Training ou module Awena dans ce patch. Le filtre personnel n'est pas exhaustif lorsque les calendriers ne publient pas les identifiants individuels. Les accords et clés des flux partenaires restent requis.
