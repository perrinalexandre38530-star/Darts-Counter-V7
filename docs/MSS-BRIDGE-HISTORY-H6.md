# H6 — Match Connect simplifié (ZIP 98)

- Une navigation Importer / Parties / Joueurs / Cloud ; fichiers et options en haut à droite. Compte, identités, partenaires, capture dans Options. Archives d'autres profils dans un volet replié.
- Importer : une action contextuelle (autoriser le service, récupérer, valider le lot). Mode complet par défaut, résultats seuls et relecture dans Mode et assistance. Consentement explicite conservé.
- Un lot vide valide et sans anomalies est clôturé sans toucher aux archives. Un lot vide avec anomalies peut être clôturé explicitement ; le journal peut être exporté avant clôture. Les lots non enregistrés restent persistants.
- H6 : déduplication des cartes déjà connues, enrichissement des rapports partiels, garde explicite au-delà de 15 000 cartes connues, nouvelles tentatives de défilement bornées. Reprise depuis la liste source, pas de mémorisation de position exacte. Le moteur reste limité aux duels X01 terminés de GameLikeApps. Les gardes d'identité, de paquet et de stockage restent actives.
- Les pages listes affichent trois parties/joueurs par page. Les zones de détails restent défilables si nécessaire.
- Installation : intégrer les fichiers à la racine en conservant les chemins, puis lancer `powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\install-history-pilot-h3.ps1`. Le script vérifie maintenant H6. Contrôler `Session H6 démarrée.` dans `adb logcat -s MssHistoryBridge`.
- Aucune migration SQL supplémentaire. Si H5B n'a pas encore été déployé côté Supabase, sa migration reste nécessaire.
- Tests locaux : H1, H2, H3, H5B (backend simulé), H6 (plan et contrats statiques). Le build complet, le rendu mobile et le comportement de défilement réel restent à valider.
