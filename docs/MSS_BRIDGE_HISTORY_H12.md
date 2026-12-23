# H12 — robustesse scan / mémoire / session

Base : Darts-Counter-V7(5).zip. Les six fichiers H11 sont présents et identiques. Extraire uniquement les fichiers du patch à la racine du dépôt. Aucun changement de schéma IndexedDB, cloud, historique V4, ni de permissions Android.

## Correctifs
- Le pilote tente un retour en haut de la liste à chaque démarrage/reprise, y compris si l'application source s'ouvre sur le détail d'un match reconnu. Les actions de retour restent limités aux contrôles reconnus de Compteur de fléchettes. La remontée est bornée, avec détection d'absence de progression. Si le contrôle de scroll ne répond pas, le parcours utilise la position disponible ; la complétude d'une liste non observable ne peut pas être garantie. Les rapports déjà connus ne sont pas rouverts lors d'un scan de nouveautés, même si leurs cartes peuvent être traversées à nouveau.
- Graphiques : un seul tableau de pixels de la zone candidate (maximum trois millions de pixels) au lieu du tableau de l'écran entier. Le bitmap logiciel complet, encore nécessaire à la capture, est libéré avant l'OCR. Les erreurs d'allocation interceptées abandonnent le graphique plutôt que le rapport classique ; une zone trop grande est ignorée. Les secteurs manquants restent inconnus.
- Taille des lots : seuil préventif de 8 Mo, plafond existant de 12 Mo conservé, pages d'une rencontre bornées à 250 Ko. Les groupes hors limites ne sont pas envoyés au parseur. En cas de rapport trop volumineux, les pages précédemment lues peuvent être gardées ; valider le lot et relancer par sélection si nécessaire. Un arrêt préventif ne signifie pas que tous les matchs ont été lus.
- Une sélection affiche le nombre de rapports ciblés restant à récupérer (non trouvé, rejeté ou non encore ouvert). La présence d'un rapport ne garantit pas que toutes ses statistiques/impacts soient présentes : la couverture reste indiquée dans l'archive.
- Un jeton de session change au démarrage ou à la reprise. La clôture d'une ancienne revue ne peut pas effacer un nouveau lot H12. Compatibilité du protocole et des checkpoints H8 maintenue ; l'ancien pilote H8 ne fournit pas ce jeton ni les améliorations natives.

## Installer le pilote Android
Depuis PowerShell à la racine :
`powershell -ExecutionPolicy Bypass -File .\tools\install-history-pilot-h3.ps1`
Ce script existant construit et installe le pilote debug sur l'appareil ADB connecté. Il conserve son identifiant d'application. Vérifier H12 à côté de GameLikeApps dans Match Connect. Le scan d'accessibilité reste celui du pilote debug ; pas de nouvelle diffusion publique.

## Tests
Dix suites Node 24 (H1, H2, H6.3, H6.4, H6.5/H7, H8, H9, H10, H11, H12) réussies. H12 couvre le modèle de revue, la protection contre une session périmée, et les contrats statiques du code Android. L'environnement n'a ni SDK Android ni node_modules ; build web complet, compilation Android et validation de la reprise, performances et graphiques sur téléphone restent indispensables.
