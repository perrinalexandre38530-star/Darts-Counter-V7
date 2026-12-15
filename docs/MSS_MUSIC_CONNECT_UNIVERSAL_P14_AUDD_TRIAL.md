# P14 — activation AudD (base V7(25))

Une seule manipulation de secret : Cloudflare > Workers & Pages > multisports-scoring > Settings > Variables and Secrets > Production > Add > MSS_AUDD_TOKEN > coller la clé AudD > Encrypt > Save. Ne pas envoyer la clé dans GitHub ou le chat. Déployer ensuite ce patch avec les Pages Functions par le processus habituel.

La configuration publique est activée mais reste bloquée sans le secret et la base de quotas. Aucune nouvelle base. Plafonds MSS conservés : 20 appels/jour global, 12/jour/client, 250 total, 5/session. Tous les appels au fournisseur comptent, même en échec. Par prudence, le service est désactivé à partir du 28 décembre 2026 à 00:00 UTC, y compris juste avant un appel fournisseur. Ces limites ne garantissent pas la gratuité si le compte est utilisé ailleurs ou si les conditions fournisseur changent. Vérifier les conditions et le plafond fournisseur, ne pas souscrire d'abonnement payant pour le test.

Vérifier https://multisports-scoring.pages.dev/api/music/recognize : enabled=true et status=ready après le déploiement. Ce statut ne vérifie pas la validité de la clé chez AudD. Ensuite tester depuis le centre de contrôle MSS : manuel, sélectionner un onglet Chrome/Edge avec audio, puis automatique, changer de titre et attendre la prochaine analyse (environ 60 secondes si MSS visible). Les utilisateurs ne saisissent aucune clé. Un partage explicite est requis. La reconnaissance transmet un court extrait audio au fournisseur.

Windows : configuration de publication P12 inchangée ; la capture montre available=false. Ce patch ne contient pas d'EXE et ne publie pas de release. YouTube, Deezer, sauvegardes et synchronisation inchangés.

Tests P10 et P13 réussis en simulation Node 22, y compris nouvelle date limite passée/invalide/future et blocage sans appel fournisseur. Configuration TOML validée sans modification des autres bindings. Aucun appel réel AudD, build global ni déploiement exécuté.
