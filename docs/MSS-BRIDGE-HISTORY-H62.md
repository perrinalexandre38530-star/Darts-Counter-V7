# MSS Bridge History H6.2 — ZIP 99

Cumul H6.1 (détection de Compteur de fléchettes et icône Android authentique) et H6.2 (impacts par secteur, X01 terminé de 2 à 10 joueurs). Uniquement les applications compatibles effectivement installées sont proposées pour la récupération. Le pilote reste distinct de l'application de production.

## Installation et essai

Extraire à la racine du projet en conservant les chemins. Exécuter `powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\install-history-pilot-h3.ps1`. Si nécessaire, désactiver puis réactiver le service MSS Bridge History (pilote) dans Accessibilité Android pour les nouvelles capacités.

Profils → MSS MATCH CONNECT → Applications → Compteur de fléchettes → autoriser la lecture → Récupérer mes parties. Dans la source, afficher Tous les jeux. Laisser le pilote travailler sans interaction concurrente. Revenir dans MSS pour valider le lot. Les observations optiques doivent être vérifiées avant enregistrement. L'option Impacts par secteur est disponible dans Mode et assistance, en mode complet sur Android 14+. Le mode résultats seuls ne lit pas les graphiques.

Le pilote capture uniquement la fenêtre source autorisée, en mémoire locale, et tente de reconnaître chaque histogramme et ses graduations. Il balaie horizontalement le graphique reconnu, avec recouvrement et limites de temps et de gestes. Les observations contradictoires ou non fiables sont écartées. Un secteur absent reste inconnu, pas zéro. Un échec graphique ne doit pas invalider un rapport textuel déjà vérifié. Les impacts sont agrégés par secteur, sans ordre des fléchettes ni coordonnées précises. Les parties multijoueurs ne sont pas exportées comme duels de tournoi.

Journal : `adb logcat -s MssHistoryBridge` ; marqueur `Session H6.2 démarrée.`. Les valeurs sont consultables dans Parties et les statistiques externes. Les anciens clients peuvent ne pas accepter les nouveaux champs ou les parties multijoueurs : mettre à jour tous les appareils avant la synchronisation cloud. Pas de nouvelle migration SQL ; la migration H5B reste nécessaire pour le cloud. History V4 et le verrou de restauration natif ne sont pas modifiés.

## Validation

Tests H1/H2/H3/H5B/H6/H6.2 et contrôle TypeScript des moteurs, test Java autonome de lecture des barres. Les deux captures réelles ont servi à tester le calcul des hauteurs avec des graduations annotées manuellement : Alex T20=1, Roms T5/T12=1, Fanny secteur 0=9 et S7=5. La reconnaissance OCR automatique, les gestes sur le téléphone, les permissions Android et la compilation Gradle complète restent à valider sur appareil. Le build web complet n'a pas été exécuté. Les résultats visuels ne sont pas garantis exhaustifs et ne remplacent pas les données sources.
