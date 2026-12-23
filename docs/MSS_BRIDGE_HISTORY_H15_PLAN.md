# MSS Match Connect — H15 / plan et validation
Base vérifiée : Darts-Counter-V7(12).zip. Les cinq fichiers H14 sont identiques au dernier patch livré.

## Plan
| Étape | Fonction | État |
|---|---|---|
| H1 | Ouvrir Compteur de fléchettes, navigation et extraction des résultats X01 terminés | Intégré, première récupération signalée |
| H2 | Scan rapide, pauses, gestion des erreurs | Intégré ; vitesse réelle à mesurer |
| H3–H4 | Archives locales, liens joueurs/profils, statistiques | Intégré ; à vérifier sur données réelles |
| H5 | Synchronisation privée et séparation compte/profil | Intégré ; cloud réel à vérifier |
| H6–H7 | Interface simplifiée, sélection, statistiques, impacts et ciblage à la partie | Intégré ; lecture graphique à vérifier |
| H8 | Reprise et scan incrémental | Intégré ; 47 parties à retester |
| H9 | Archives, conflits et synchro multi-appareils | Intégré |
| H10 | Liaison compétition | Intégré |
| H11 | Registre des adaptateurs et collecte de traces consentie | Intégré, un seul adaptateur vérifié |
| H12 | Stabilisation du pilote Android | Intégré (protocole H8, patch H12) |
| H13 | Contrôle avant/après et dédoublonnage compte | Intégré |
| H14 | Vue unifiée du compte et association directe | Intégré |
| H15 | Test local de bout en bout avec IndexedDB isolé | Livré ; exécution réelle sur navigateur/téléphone à faire |
| H16 | Validation du scan réel, reprise, synchro, profil et graphiques | À faire sur l'appareil |
| H17 | Nouveaux adaptateurs, un par source validée | En attente de vrais matchs de référence |

## Test intégré
Match Connect → Fichiers (icône dossier) → Test de fonctionnement local → Tester la passerelle.
Le test utilise exactement les fonctions de stockage de production mais dans une base IndexedDB au nom aléatoire, séparée. Aucun événement de mise à jour des archives réelles ni requête réseau. La base temporaire est supprimée en fin de test, y compris si un contrôle échoue. En cas d'interruption du navigateur, une base temporaire sans données personnelles peut subsister. Aucune base de production n'est supprimée.
Le jeu de données est une transcription anonymisée du résultat exemple Sam–Jo : 301, 28/03/2026 20:03, 1–0, 26 fléchettes, 34,73 de moyenne, 16 au checkout, reste 29 chez le perdant. Les impacts sont synthétiques (S7=2, D16=0) et ne décrivent pas la partie réelle.
Les sept contrôles : parse/date, écriture/relecture, dédoublon/sélection, enrichissement entre deux profils, association/statistiques externes, bilan combiné avec impacts connus/inconnus, transfert JSON/isolation. Ne vérifie ni OCR ni accès Android ni cloud réel ni rendu du centre de stats global.

## Validation réelle H16
1. Faire le test local : attendu 7/7 et base temporaire supprimée.
2. Sur appareil Android équipé du pilote H12, ouvrir Compteur de fléchettes, lancer un scan Express avec limit=1, valider la partie. Le contrôle H13 doit indiquer +1 si elle était inconnue, 0 sinon.
3. Revenir au même match, demander stats et impacts. Vérifier date historique, valeurs observées (pas de valeurs inventées), aucune nouvelle partie logique. Relancer le scan express pour vérifier le dédoublonnage.
4. Associer le joueur source au profil MSS. Contrôler Historique → Parties externes, Stats externes et Bilan X01 combiné. Les parties externes ne deviennent pas des parties natives History V4.
5. Scanner 10 parties, mettre en pause, utiliser le téléphone, revenir à MSS et reprendre ; le scan par accessibilité ne peut pas défiler dans l'application source lorsque celle-ci n'est pas au premier plan.
6. Synchroniser les archives, vérifier le deuxième appareil et l'isolation hors connexion.
7. Si anomalie, exporter H13 avant/après (totaux sans données personnelles), noter l'étape et la durée.

## Vérification de livraison
13 suites Node (H1, H2, H63, H64, H65-H7, H8, H9, H10, H11, H12, H13, H14, H15) réussies. H15 exécute les sept contrôles avec un double mémoire, et vérifie structurellement le branchement IndexedDB isolé ; le navigateur local n'est pas exécutable et les dépendances npm et SDK Android sont absents. Build/typecheck global, vrai IndexedDB, pilote Android et cloud à confirmer sur l'appareil. Aucun nouveau fournisseur automatique n'est déclaré opérationnel.
Commande autonome : node --experimental-strip-types tools/test-match-connect-history-h15.mjs
