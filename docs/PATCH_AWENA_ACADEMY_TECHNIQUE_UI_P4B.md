# AWENA ACADEMY — P4B · Interface technique
Base : Darts-Counter-V7(42).zip. Patch de remplacement ciblé.

- GRIP et STANCE : guide illustré compact, navigation basse avec pictogrammes BottomNav, actions ÉTAPES / AWENA / EXERCICE / QUIZ. Les étapes, l'exercice, le quiz et la latéralité sont des sous-vues dans le bloc flottant existant ; pas de dialogue imbriqué.
- Cyan : apprentissage/navigation ; or : exercice/latéralité ; violet : voix/bilan ; vert : validation.
- Aucun texte de légende sous les illustrations. Les images WebP, contenus, clés de progression et modèles de sauvegarde existants ne sont pas modifiés. Le lien Dartshopper reste disponible dans les réglages STANCE.
- La fenêtre technique passe au-dessus de la TopNav globale. Les autres fenêtres Academy et la TopNav elle-même ne sont pas modifiées.
- Atelier : commandes vocales et retour guide par icônes ; bilan séparé de l'atelier ; ouverture automatique du bilan en fin de séance. Les sous-vues et historiques peuvent défiler à l'intérieur si nécessaire ; le guide principal adapte sa photo à l'espace disponible.

## Vérifications
`node tools/test-awena-technique-ui-p4b.mjs`
`node tools/test-awena-grip-p4.mjs`
`node tools/test-awena-stance-p3.mjs`
`node tools/test-awena-academy-ui-v195.mjs`

Tests Chromium isolés, avec composants React compilés et runtime React 18.3.1 issu du build Samsung de l'archive de référence : les 6 leçons GRIP et 8 STANCE en 360×640, 390×844, 844×390, 1280×720 et 320×480 ; vérification des dimensions, des images et de la navigation. Exercice, quiz, latéralité, validation, atelier complet et bilan testés sur les deux guides avec stockage simulé en mémoire. Build complet MSS et rendu sur appareils physiques non effectués.

Extraire à la racine du projet en écrasant les fichiers correspondants.
