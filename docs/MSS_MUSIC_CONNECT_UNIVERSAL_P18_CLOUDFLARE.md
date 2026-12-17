# MSS Music Connect — P18 — Correctif du relais HTTP 502
Base : Darts-Counter-V7(30).zip (P17 intégré).

## Cause identifiée
`functions/api/music/recognize.ts` utilise `redirect: 'error'`, tandis que `wrangler.toml` fixe `compatibility_date = "2026-07-21"` et ne contient pas `fetch_redirect_error`. Cloudflare indique que cette option, introduite le 28/11/2026, nécessite ce flag pour les dates antérieures au 22/12/2026. L'appel peut donc échouer avant d'atteindre AudD, ce qui correspond à la branche `providerStage: transport` (HTTP 502). La réponse HTTP 502 seule ne prouve pas que cette incompatibilité est l'unique cause en production.

Référence : https://developers.cloudflare.com/changelog/post/2026-11-28-fetch-redirect-error/

## Correction
- Utiliser `redirect: 'manual'`, compatible avec la configuration existante, sans modifier la date de compatibilité globale.
- Refuser explicitement 301, 302, 303, 307 et 308, sans suivre leur destination ni renvoyer la clé ou le fichier.
- Conserver les diagnostics `redirect`, `transport`, `timeout` et codes AudD dans le centre de contrôle ; messages plus précis dans la topnav.
- Aucun changement des quotas, du secret, du format WAV, de la capture, des autres plateformes ou des versions natives.

## Validation
Tests Node/SQLite : P10 (quotas), P13 (modes et diagnostics), P17 (WAV et relais). Le mock du runtime ancien rejette `redirect: error`; la version originale échoue au test de reconnaissance, la version corrigée réussit. Les cinq redirections sont refusées sans appel supplémentaire. TypeScript strict ciblé et garde-fou musique réussis. Aucun appel réel à AudD ni déploiement effectué.

## Installation
Écraser les fichiers du ZIP dans V7(30), puis déployer normalement le site et ses Pages Functions. Aucun changement de secret ou de configuration Cloudflare. Dans MSS public, vérifier P18 dans le centre de contrôle et tester « Détecter maintenant » sur l'onglet YouTube en lecture. Si une erreur subsiste, le centre de contrôle affiche le diagnostic technique ; la réponse JSON du POST `/api/music/recognize` dans Réseau > Réponse permet également de le relever sans exposer la clé. Ne pas répéter les tests inutilement, les tentatives consomment le quota MSS.
