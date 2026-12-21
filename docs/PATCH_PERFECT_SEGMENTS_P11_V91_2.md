# P11 — PERFECT SEGMENTS — V91(2)

Extraire à la racine du projet. Aucun changement de App.tsx, main.tsx, package.json, stockage des matchs ou données personnelles.

- Une session de lecture History V4 par analyse (une seule réconciliation legacy), lecture des payloads par ID physique, une transaction par match avec toutes les requêtes lancées avant les attentes. Vérification du compte et des tombstones.
- Résultats provisoires dès la première partie puis toutes les cinq parties, conservation du dernier bilan lors d'une actualisation.
- Les mises à jour sont mises en attente pendant une analyse et regroupées; les événements de projection X01 ne déclenchent plus de nouvelle reconstruction. Actualisation manuelle en fin de lecture.
- Limites d'attente asynchrones (20 s pour ouverture, 10 s Training, 8 s par partie). Deux délais consécutifs terminent la lecture History en état partiel explicite, sans masquer le Training. Les données non lues sont signalées.
- Cache d'identité/dartset local à chaque extraction de match, sans modifier les profils.
- En cas de bilan nul, indique les volées exactes trouvées tous profils confondus pour distinguer attribution et absence d'impacts disponibles.

Tests unitaires Node : 7 fichiers test-perfect-segments*.ts passent, dont scénario synthétique 129 parties + 38 séances, S20 x3, identifiants anciens, premier résultat à 1/167, annulation et ligne illisible. Aucun chiffre issu des données personnelles du joueur n'est simulé dans l'application. La validation navigateur sur les données réelles et le build complet restent à effectuer.
