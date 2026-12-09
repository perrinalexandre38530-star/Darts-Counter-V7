# Correctif build — ZIP 113

Cause : `LiveUiP7.tsx` et `liveUiP7.ts` partagent le même nom de module sans tenir compte de la casse. Le hook est déplacé dans `src/sportsLive/liveUiHooksP7.tsx`, les sept imports sont redirigés et le dictionnaire reste inchangé.

Après extraction du patch à la racine du dépôt, exécuter dans PowerShell :

```powershell
Remove-Item -LiteralPath 'src/sportsLive/LiveUiP7.tsx' -ErrorAction SilentlyContinue
node tools/test-live-darts-ui-p7.mjs
```

Puis `npm run build`. Ne lancer `npx cap sync android` que si le build a réussi. Le ZIP ne peut pas représenter la suppression de l'ancien fichier ; la commande ci-dessus retire uniquement l'ancien hook, pas le dictionnaire `liveUiP7.ts`.

Les propriétés dupliquées ont été retirées en gardant la valeur effective précédente ; les six globs d'avatars ont été modernisés ; les deux images neutres manquantes sont remplacées par un fond CSS neutre sans toucher aux images darts. Aucun changement SQL, Edge, Android natif ou MATCH CONNECT.
