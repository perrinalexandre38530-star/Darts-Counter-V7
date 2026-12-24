# Carte technique — inventaire P1
Chemins observés dans le ZIP, responsabilités à confirmer par lecture ciblée :
- `src/main.tsx`, `src/App.tsx` : points d'entrée et orchestration.
- `src/pages/`, `src/components/`, `src/hooks/`, `src/contexts/` : interfaces et intégration.
- `src/lib/`, `src/engine/`, `src/x01/`, `src/games/`, `src/store/` : logique et état ; vérifier les dépendances exactes avant édition.
- `src/training/`, `src/stats/`, `src/awena/`, `src/kids/`, `src/i18n/`, `src/theme/`, `src/styles/` : domaines dédiés.
- `src/lib/matchConnect/`, `src/components/matchConnect/` : passerelle de matchs.
- `supabase/`, `cloudflare/`, `functions/` : services ; ne pas modifier les contrats ou migrations sans audit.
- `android/`, `desktop/`, `tv-samsung/`, `MULTISPORTSSCORINGTV/`, `scoring-radar/` : cibles et sous-projets.
- `tools/`, `tests/`, `package.json` : contrôles et scripts.
MSS AI CONTROL existe déjà : `tools/mss-ai-control-preflight.mjs`, `tools/mss-ai-control-dashboard.mjs`, `tools/mss-ai-control-zip-guard.mjs`, `tools/mss-ai-control-dev-agent-v15.mjs`. Lire `docs/MSS_AI_CONTROL_CONSOLE_V4.md` et les sources actuelles avant extension. Ne pas créer de console concurrente.
