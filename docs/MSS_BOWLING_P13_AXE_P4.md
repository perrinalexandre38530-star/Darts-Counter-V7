# MSS Bowling P13 / Axe Throwing P4 — 29 décembre 2026

Référence exclusive : Darts-Counter-V7(8)(4).zip
SHA-256 : 58bc481f2a71a5fb93f5d7901eda901ae0d1309db5a01055c61950e7bad5313d

## Fonctionnalités
- Préservation des variantes Bowling P10, statistiques historiques P11 et compétitions P12/P3. Le moteur Ten-pin, X01, le codec History V4 et la monétisation ne sont pas modifiés.
- Entraînements Bowling : strikes, spares (deux lancers légaux, strikes exclus du dénominateur), précision exacte et régularité au-dessus d'un seuil choisi. Sélection de profils DARTS, 5/10/20/30 tentatives, compteurs, séries, records et progression comparables, reprise et annulation. Sauvegardes locales par compte distinctes des parties : pas de synchronisation History V4 pour ces séances, pas de pollution des statistiques Ten-pin. Aucun mode Challenge ou Academy incomplet n'est annoncé comme jouable.
- Haches : classique historique inchangé ; variantes duel WATL REC 2026 et IATF Standard. Configurateur existant, cible schématique interactive et boutons explicites pour déclarer et noter les valeurs, annulation et checkpoints History V4, classement réel, revanche avec nouvel identifiant, archive et centre statistique filtré par variante. Le juge ou les joueurs confirment les valeurs physiques et la mesure éventuelle. La cible n'est ni un simulateur ni un outil de mesure.
- 14 WebP FR/EN 1200×230 issus de la charte et des logos présents dans la référence ; aucune modification des anciens visuels.
- Les compétitions haches P12 demeurent en classique (10 lancers, sans bonus) : aucune insertion d'un résultat des nouvelles variantes dans ces compétitions. Sélection officielle des formats compétition et divisions supplémentaires hors de cette phase.

## Règles vérifiées
Sources primaires consultées le 29/12/2026 :
- WATL : https://worldaxethrowingleague.com/2026-official-rules/
- Guide WATL : https://worldaxethrowingleague.com/community/watl-competitors-league-guide/
- IATF : https://internationalaxethrowingfederation.com/match-format-and-scorekeeping/
- IATF : https://internationalaxethrowingfederation.com/standard-scoring/
- IATF : https://internationalaxethrowingfederation.com/2024-rule-amendments/
- IATF : https://internationalaxethrowingfederation.com/rules2/big-axe/

WATL : 10 lancers chacun, zones 0 à 6, deux appels de Killshot, score 7/8 sur appel, fermeture à la hauteur touchée, chute donnant un appel supplémentaire sauf au dernier lancer, changement de cible à mi-match. Au-delà des deux hauteurs fermées, l'appel supplémentaire utilise la hauteur opposée au dernier Killshot réussi (convention locale pour rendre exploitable la règle d'appel supplémentaire). Égalité : paires de Killshots en rotation horaire, adjudication manuelle possible à partir de la troisième paire ratée si mesurable. IATF : 3 manches de 5 obligatoires, zones 0/1/3/5, Clutch annoncé sur le dernier lancer (7 ou 0), majorité relative des manches, départage Big Axe par paires à score supérieur, réouverture Clutch après bull-in, retour au bull-in après trois échecs. Les bonus de départage ne sont pas ajoutés aux scores réglementaires. Pas d'homologation officielle : équipement, arbitre, changements d'ordre convenus, fautes physiques, variantes Premier/Am/Pro, playoffs et Duals ne sont pas automatisés. Les règles WATL 2027 ne sont pas activées.

## Contrôles
- `node tools/test-bowling-p13-axe-p4.mjs` : règles, appels, refus, chute, départage, mesure, sérialisation History, annulation, exercices et 14 images.
- `node tools/test-precision-p12.mjs` : passé sur référence puis sur patch.
- Autres tests Bowling P3–P11, équipes P4.2 (attendu de disponibilité étendu), Precision P1/P2 et monétisation : voir bilan ci-dessous.
- `test-bowling-darts-ui-p4-3.mjs` échoue déjà sur la référence non modifiée : assertion statique historique `msc-home-layout` (Home Premium actuel). Ne pas restaurer cette ancienne classe pour masquer le défaut du test.
- `npm run typecheck` bloqué : node_modules/typescript/package.json absent. `npm run build` : gardes initiales exécutées, Vite absent. Pas de rendu navigateur H/V ni de test tactile réel possible sans compilation. Le responsive réutilise GameplayLayout, TenpinPages/X01PagedContent, CSS premium et media queries ; non validé visuellement.
- ZIP différentiel par comparaison CRC avec l'archive source. Aucune suppression, aucune mise en production.

## Suite
Tester avec dépendances réelles (typecheck/build puis mobile portrait/paysage, tablette et TV). Tester entrée de chaque zone et appel, mesures réelles, reprise de deux parties distinctes et vérification History V4. Étendre ensuite les compétitions aux règles officielles et la synchronisation des entraînements.

Bilan final : 14 scripts réussis / 15 exécutés ; seul l’ancien test Home P4.3 échoue à l’identique sur la base.
