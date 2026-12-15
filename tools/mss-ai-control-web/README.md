# MSS AI CONTROL Web — Mission 0012

Première version navigateur autonome, distincte de MULTISPORTS SCORING.
Le Worker ne réutilise ni les routes publiques, ni le stockage R2, ni le serveur local Node.
Aucun registre réel ou secret n'est versionné dans ce dépôt public.

## Disponible dans ce socle

- Lecture du registre MSS v1 depuis un KV dédié privé (clé registry:current).
- Tableau de bord, filtres par chantier et état, consultation des missions, préparation et copie d'une mission supervisée.
- Contrôle de l'identité authentifiée Cloudflare Access et de l'audience attendue sur chaque route. Absence de configuration = 403.
- Lecture seule : aucune exécution shell, aucune modification Git ou KV, aucune session d'agent simulée.
- Pas de cache ni de chargement de scripts tiers.

## Recette par Codex (pas par le propriétaire)

1. Travailler uniquement sur cette branche. Rejouer node --test tools/mss-ai-control-web/worker.test.mjs. Qualifier avec Wrangler et une identité fictive dans un environnement isolé. Ne jamais activer le bloc Access dev en production.
2. Préparer le Worker autonome mss-ai-control dans le compte Cloudflare existant. Ne pas modifier le projet Pages multisports-scoring, ses routes ou ses bindings. Vérifier le niveau gratuit et ne pas souscrire de service payant.
3. Créer un KV dédié, non partagé avec la production MSS. Importer le dernier registre permanent validé depuis les livraisons privées du propriétaire, sans écraser un registre plus récent. Vérifier son intégrité et conserver le fichier original et son empreinte. Ne pas publier le registre dans Git.
4. Mettre en place une politique Cloudflare Access sur ce Worker uniquement, pour le propriétaire identifié. Pas de règle Everyone, Bypass, ou domaine Gmail entier. Renseigner MSS_OWNER_EMAIL et MSS_ACCESS_AUD côté serveur et le binding MSS_REGISTRY. N'exposer aucun secret au navigateur.
5. Avec une URL distincte, vérifier sans session, mauvaise identité, mauvaise audience et propriétaire. Tester les routes /, /app.js, /api/registry, l'absence de cache et de fuite par URL alternative. N'activer aucune preview non protégée.
6. Seulement après preuve positive, fournir l'URL utilisable au propriétaire. Ne pas lui demander de copier le projet, de lancer CMD ou d'utiliser PowerShell.

## Suite

Reprendre MSS-0015 et MSS-0016 et le registre intégral 0011. Prévoir des imports de rapports authentifiés, versionnés et contrôlés, puis l'intégration des ateliers. Ne pas connecter le serveur local Node à Internet et ne pas déverrouiller V16. Les fonctions QA, génération graphique/vidéo, sessions Codex et consolidation de sauvegardes ne sont pas exécutées par ce socle. Aucun déploiement du produit public ni migration R2.

Documentation Cloudflare : https://developers.cloudflare.com/workers/configuration/cloudflare-access/
