# A8 — Test CMP Google (V54)

Avant déploiement : désactiver les annonces automatiques dans AdSense et conserver VITE_ADSENSE_ENABLED absent ou false. La balise Google peut effectuer ses propres échanges réseau ; ce patch ne crée aucun emplacement ni appel push publicitaire. Ne pas utiliser le mode KIDS dans cette session de diagnostic : la balise chargée ne peut pas être déchargée de manière fiable lors d’une navigation SPA.

Extraire à la racine du dépôt. npm run build, puis commit/push et attendre le déploiement Cloudflare production.

Fermer toutes les fenêtres privées, ouvrir une nouvelle fenêtre privée sans bloqueur, visiter https://multisports-scoring.pages.dev/?fc=alwaysshow&fctype=gdpr . Tester uniquement en adulte. Dans Network filtrer adsbygoogle et fundingchoices ; dans Console vérifier typeof window.googlefc et typeof window.__tcfapi. Fermer la fenêtre après le test.

Ce patch est volontairement limité au diagnostic explicite. Aucun chargement CMP sur une visite normale, aucune modification AdMob ou des règles TCF existantes. L’intégration permanente et le retrait du consentement restent à réaliser après validation du test. Aucun réexamen avant ces validations. La balise Google peut ne pas afficher le message si le site ou le compte est inéligible, ou si le réseau bloque les scripts.
