# MSS Music Connect — P7-HF3 : vérification réelle du pilote
Base : V37(1) + P6 + HOTFIX_CONFIG + P7-HF2 intégrés.
Ne remplace pas wrangler.toml. Le Client ID public et le verrou de production restent inchangés.

Le diagnostic HF2 `pilot_auth_unavailable` ne prouve pas à lui seul quel binding manque.
Le code HF2 refusait immédiatement une session NAS si JWT_SECRET était absent
dans Pages. HF3 tente d'abord la validation locale si possible, puis utilise
l'autorité NAS existante (`https://api.multisports-api.fr/auth/me`) si nécessaire.
Le backend vérifie la signature et renvoie le compte réel. L'identifiant doit
correspondre au sujet du JWT et l'adresse retournée doit être autorisée par
FOUNDER_EMAILS. Aucun secret ni jeton du backend n'est renvoyé au navigateur.
Le contrôle Supabase est conservé. Pas d'ouverture publique anticipée.

Installation : extraire à la racine, commit/push et déployer Cloudflare Pages
avec les Functions, comme d'habitude. Ouvrir le site officiel dans Chrome,
actualiser (Ctrl+F5), Réglages > Audio > Vérifier la disponibilité.
Le marqueur P7-HF3 apparaît si YouTube reste indisponible.

Si blocage : noter le code affiché à côté de P7-HF3.
- FOUNDER_ALLOWLIST_MISSING : binding FOUNDER_EMAILS absent côté Pages.
- NAS_AUTH_UNREACHABLE / NAS_AUTH_HTTP_5xx : autorité NAS inaccessible ;
  le binding JWT_SECRET existant peut permettre la vérification locale.
- SUPABASE_CONFIG_MISSING : configuration Supabase côté Pages manquante.
- SUPABASE_AUTH_UNREACHABLE / SUPABASE_AUTH_HTTP_5xx : autorité Supabase inaccessible.
Ne transmettre aucun jeton, secret ou capture de variables confidentielles.
Si aucun code apparaît, vérifier l'endpoint de production /api/music/config
dans l'onglet Réseau (réponse uniquement, jamais les en-têtes de requête).

11 suites audio exécutées sur la base reconstruite avec Node 22.16.
Les tests sont simulés ; aucun test sur le compte réel, aucun build Vite complet.
Aucun fichier des sauvegardes, de Google Drive ou des moteurs de jeu modifié.
