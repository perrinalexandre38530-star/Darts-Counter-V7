# P5 — activation contrôlée AdSense

Le V34 contient déjà AdMob Android en production dans config/admob.public.json, UMP, télémétrie et les fichiers ads.txt/app-ads.txt. Aucun identifiant Android modifié. Les deux campagnes X01 restent directes, sans réseau Google dans la rotation.

## Web : prérequis
1. Dans https://adsense.google.com/ vérifier le compte et faire approuver le domaine de production. Vérifier que le publisher ads.txt correspond au compte AdSense (ne pas supposer que le compte AdMob suffit).
2. Créer un bloc Display horizontal de hauteur 90 px, récupérer le client ca-pub et le slot numérique.
3. Installer une CMP certifiée Google compatible TCF, via ses instructions officielles, avec accès permanent aux préférences et publication du message. Ce patch ne fournit pas la CMP. Le garde conservateur n'autorise que les consentements TCF positifs en zone RGPD; hors zone et refus, fallback local. La CMP doit gérer les restrictions éditeur et transmettre les signaux Google; validation juridique et technique nécessaire.
4. Dans Cloudflare Pages, variables de build production uniquement : VITE_ADSENSE_ENABLED=true, VITE_ADSENSE_CLIENT=ca-pub-..., VITE_ADSENSE_STATS_SLOT=..., VITE_ADSENSE_HOST=domaine exact sans https ni slash. Redéployer. Laisser désactivé tant que CMP et compte non validés. Ne pas activer Auto ads sans audit des routes Kids et jeu.
5. Tester consentement refusé/accepté/révoqué, Premium, absence CMP, adblock, taille 300 px, navigation, absence de chevauchement. Ne jamais cliquer sur ses propres annonces. Vérifier les rapports AdSense. Pas de refresh applicatif.

## Android
Utiliser les blocs existants, vérifier l'état de diffusion dans AdMob et le diagnostic MSS, tester sur appareil déclaré test. Google recommande un refresh optimisé et une séparation des commandes. Ne pas insérer dans la rotation X01. Les identifiants présents ne prouvent pas que le compte est approuvé ou que des revenus sont générés.

## Limites
Un seul emplacement Web pilote (Stats sous header), pas de régie dans X01, pas de CMP intégrée, pas de revenus vérifiés. Les compteurs P4 ne sont pas des données de facturation Google. Tester la compilation et le rendu réel avant activation. Le bloc Web peut rester vide si Google ne remplit pas l'annonce.
