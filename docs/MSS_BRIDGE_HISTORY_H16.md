# H16 — Bilan des scans réels
Référence : Darts-Counter-V7(13).zip, H15 intégralement présent.
Protocole historique H8 conservé, pilote debug amendé H16 (compatible avec les anciens brouillons).

## Changements
- Chronomètre monotone natif depuis le démarrage jusqu'à la pause/fin, cumulé entre reprises, hors temps arrêté. Il comprend l'attente de navigation et de lecture, mais pas le temps de validation MSS. Après fermeture brutale ou reprise d'un ancien pilote, la durée annoncée est un minimum mesuré. Ce n'est pas une mesure CPU.
- Les passages, défilements et cartes connues ignorées du dernier passage sont disponibles au chargement du brouillon, également après redémarrage du service. Pas de compte cumulé fictif des cartes ignorées entre reprises. Le compteur de passages couvre les passages mesurés seulement pour un ancien brouillon.
- Le lot natif n'est analysé qu'une fois à l'ouverture de la revue au lieu de deux. Le parcours des écrans Android n'est pas accéléré artificiellement : aucune promesse de vitesse avant mesure sur téléphone.
- Fichiers → Dernier scan · bilan : temps, résultats lus, nouveautés/enrichissements à valider, parties déjà connues, avertissements, compteurs logiques d'enregistrement et taille de l'archive avant/après validation. Export anonyme JSON, en mémoire durant l'ouverture de Match Connect. Le bilan décrit la dernière revue, pas toutes les revues du scan après reprises. Il reste accessible après clôture du lot tant que l'écran est monté.
- Le contrôle H13 conserve ses champs et inclut les métriques du pilote quand elles sont disponibles. Ancien pilote : les métriques non fournies restent inconnues.
- Aucun changement des données History V4, schéma cloud ou archives locales. Extension H16 du pilote limitée au build debug et aux métadonnées.

## Vérification sur téléphone
1. Intégrer le ZIP, puis reconstruire le pilote debug avec `powershell -ExecutionPolicy Bypass -File .\tools\install-history-pilot-h3.ps1`. Rechercher H16 à côté du nom GameLikeApps dans Match Connect.
2. Fichiers → Test de fonctionnement local : 7/7 attendus, base de test supprimée.
3. Applications → Express, 1 partie nouvelle. Enregistrer et revenir à Fichiers → Dernier scan · bilan ; comparer nombre de nouveautés et taille archive. Répéter avec le même lot connu : pas de nouvelle copie logique.
4. Choisir une partie déjà connue, récupérer stats ou stats + impacts et confirmer les valeurs lisibles. Vérifier 0 nouvelle partie et 1 enrichissement si nouvelles données.
5. Scanner 10 parties, faire une pause, utiliser le téléphone, revenir à MSS et reprendre. Le chronomètre n'inclut pas la pause. La récupération par accessibilité ne peut pas continuer quand l'on quitte l'app source.
6. Si un scan se bloque, relever les métriques et exporter le bilan H16, ainsi que le contrôle avant/après H13. Tester ensuite 47 parties. Vérifier liens joueurs, stats externes/bilan combiné et synchronisation sur un autre appareil.

## État
H1 à H15 : intégrés ; H16 : instrumentation et correctif livrés, validation physique non réalisée ; H17 : autres fournisseurs à adapter sur exemples réels.
14 suites Node 24 (H1/H2/H63/H64/H65-H7/H8/H9/H10/H11/H12/H13/H14/H15/H16) réussies. H16 vérifie un lot synthétique de 47, les compteurs d'ajout/enrichissement, les sauvegardes partielles, l'anonymisation et la compatibilité des métriques ; contrats Android et React vérifiés statiquement. Pas de SDK Android ni de dépendances npm installées : compilation, test réel du chronomètre, du scan, du stockage et du cloud à confirmer sur l'appareil.
