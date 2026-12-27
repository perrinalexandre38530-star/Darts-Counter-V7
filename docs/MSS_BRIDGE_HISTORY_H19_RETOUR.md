# H19 — Retour et validation du lot (base V43(1))
Les 9 fichiers H18 sont présents byte pour byte dans le ZIP Darts-Counter-V7(43)(1).
H19 conserve le protocole H8, les anciens checkpoints, l'historique, les associations, les données statistiques et le connecteur GameLikeApps. Pas de modification des autres sports.

## Parcours
1. Match Connect > Récupérer > RÉCUPÉRER 1 PARTIE.
2. Le pilote lit une nouvelle partie X01 et ses statistiques comme H18. Ouvrir Tous les jeux si nécessaire.
3. En fin normale (quantité atteinte, sélection traitée, fin de parcours), une fois le checkpoint terminal écrit, le pilote signale la fin et tente de ramener MSS au premier plan si la source est toujours active. Option Retour automatique dans MSS activée par défaut, modifiable sous Options. Aucun retour imposé sur une interruption, une pause, une sortie de la source ou un échec d'écriture. Android peut refuser l'ouverture : revenir manuellement. Aucun effacement de tâche.
4. Si l'historique n'est pas reconnu en 30 secondes au démarrage, mise en pause et checkpoint conservé plutôt qu'attendre 15 minutes. Reprendre depuis MSS avec l'historique ouvert. Ce délai ne limite pas la lecture active d'un long lot.
5. Les résultats complets au niveau demandé sont précochés ; les résultats incomplets restent affichés, non cochés, et peuvent être validés manuellement. Express et les imports sans mode connu gardent leur fonctionnement. Rien n'est enregistré sans validation.
6. La revue automatique relit uniquement une session terminée identifiée, sans envoyer une commande d'arrêt qui pourrait interrompre une nouvelle session. Vérifier la date, joueurs, score et stats puis enregistrer. L'historique et les stats déjà existants sont conservés.

## Construire et tester (Windows)
Extraire à la racine du dépôt en conservant les chemins. Enregistrer un lot déjà en attente avant mise à jour. Brancher le téléphone, autoriser le débogage USB.
```powershell
adb devices
powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\install-history-pilot-h3.ps1
```
npm ci si les dépendances manquent ou le lockfile a changé. Vérifier H8/H19 dans Assistance. Le script installe la version pilote, pas la version publique.
Test A : une nouvelle partie avec stats, retour et validation. B : options retour désactivé et retour manuel. C : ne pas ouvrir l'historique, vérifier pause après ~30 s et reprise. D : mettre la source en arrière-plan, vérifier aucune ouverture forcée. E : rapport incomplet non précoché ; vérifier puis cocher si souhaité. F : relancer un scan, vérifier absence de doublon puis association et stats du profil.
17 suites Node H1/H2/H63/H64/H65-H7/H8–H19 passées (logique JS, contrats source Java/React). Pas de compilation Android/Vite ni de mesure sur téléphone dans cet environnement ; le retour automatique doit être vérifié sur l'appareil réel. Aucun nouveau connecteur activé sans exemple réel.
Suite H20 : nouveaux adaptateurs seulement sur preuves de parties réelles ; traiter les anomalies révélées par A–F avant d'élargir.
