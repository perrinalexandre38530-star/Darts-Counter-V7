# P49 — Centre de pilotage premium
Base : Darts-Counter-V7(92)(1).zip. Appliquer à la racine du projet.

- Administration ouvre Configurateur par défaut ; indicateurs participants, rencontres jouables, terminées hors exemptions et phases déclarées.
- Navigation compacte et styles limités à Administration ; règles, joueurs et accès ouverts directement hors Challenge.
- Tableaux & tirages : les opérations existantes passent par un aperçu avant sauvegarde, avec annulation avant validation et contrôle de changement des props locales. Les formats restent soumis aux protections existantes. L'aperçu compte les changements structurels et de score, pas les timestamps ; une modification de règle seule affiche un message distinct. Les scores sont accessibles directement depuis les cartes de rencontre du tableau.
- Aucun changement des API, de l'audio ou des autres pages.

Tests : `NODE_PATH=$(npm root -g) node tools/test-admin-p49.cjs` (ou node directement si TypeScript local est installé). P48, P41 à P45, P47, P40, P39, P37 passent dans l'environnement de travail. Pas de build Vite complet ni de validation navigateur. Le contrôle de concurrence n'est pas un verrou serveur. La suppression libre de tours et de matchs KO, l'ajout de tours, l'annulation après sauvegarde et le constructeur graphique restent à développer.
