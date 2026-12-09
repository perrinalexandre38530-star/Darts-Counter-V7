# MSS MATCH CONNECT — P8C : MSS BRIDGE Android (pilote)

Base : Darts-Counter-V7(111)(1). P8B est déjà présent. Ce patch ajoute une passerelle **volontaire par capture ponctuelle**, pas une capture continue MediaProjection ni un connecteur partenaire.

## Installation

1. Intégrer les fichiers aux chemins d'origine. Publier le frontend et les Cloudflare Pages Functions (le portail invité a changé).
2. Recompiler l'application Android native : `npm run build`, puis `npx cap sync android`, puis ouvrir Android Studio / suivre le pipeline Android existant. Gradle résout `com.google.mlkit:text-recognition:16.0.1` (modèle latin embarqué). Aucun nouveau secret ou migration Supabase.
3. Installer l'APK de test sur un appareil. La simple publication web ne suffit pas pour l'OCR Android.

## Test utilisateur

- Ouvrir un tournoi X01 en legs publié et générer un QR privé P6B. Garder le lien ouvert dans le navigateur (ne pas partager son jeton).
- Dans l'application de scoring autorisée, faire une capture Android. Ouvrir MSS Android > Profils > Mon profil > MSS MATCH CONNECT > MSS BRIDGE Android > choisir cette capture dans le sélecteur système.
- Contrôler le texte et les valeurs. Les lignes explicites FR/EN préremplissent les champs ; les nombres isolés sont des suggestions à attribuer soi-même. Saisir les noms MSS dans l'ordre de la capture et le BO exact. Les champs absents restent vides, pas de déduction du joueur actif. Vérifier et copier le brouillon.
- Dans le navigateur, sur le QR privé déjà ouvert, actualiser le LIVE puis ouvrir « MSS BRIDGE Android · importer un brouillon ». Coller le JSON, charger, vérifier et publier manuellement. Le navigateur réordonne les joueurs si nécessaire ; le serveur contrôle toujours l'autorisation et la révision P8B. Le brouillon expire après 15 minutes. Aucune publication automatique ni modification du résultat officiel.
- Utiliser uniquement des captures autorisées ne contenant pas d'informations privées superflues. Les images sont traitées localement en mémoire, non conservées par MSS. Le texte brut reste dans le panneau React jusqu'à effacement/démontage ; le presse-papiers contient uniquement les champs du brouillon et les noms, pas le texte OCR, ni le QR, ni un mot de passe. Le presse-papiers relève du système Android. Ne pas utiliser de capture d'écran protégée ni contourner les restrictions d'une application.

## Limites / prochaine étape

Pilote X01 legs seulement. Modèles réels DartCounter/Dartsmind à calibrer avec captures autorisées. Le transfert passe par le presse-papiers ; pas de capture continue, de partage automatique, d'accès à l'historique privé, ni de lecture d'API. ML Kit local utilise le modèle embarqué ; contrôler les obligations SDK (diagnostics, déclaration de sécurité des données et distribution Play) avant publication. Tester le coût mémoire, l'OCR réel, le sélecteur Android et le parcours QR complet. Le futur MediaProjection éventuel devra utiliser consentement système visible, service de premier plan et arrêt explicite, après validation des conditions éditeurs ; ne pas capturer des écrans protégés.

Tests : `node --loader ...` selon le runner TS du projet, ou transpiler les tests TypeScript P8A/P8B/P8C en CommonJS pour exécution Node. Les tests P8C utilisent du texte simulé, pas des captures réelles. Aucun build Android effectué dans cet environnement.
