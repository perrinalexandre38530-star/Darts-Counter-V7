# A7 — Contrôle avant nouvelle demande AdSense

Base V46. Les dix guides FR/EN sont présents. Audit statique : 291 URL XML uniques, toutes associées à une page source (ou à la racine), aucun lien local manquant dans les dix guides.

## Exécution
Depuis la racine du dépôt :
```
node tools/audit-adsense-a7.mjs
npm run build
```
Après déploiement sur le domaine de production :
```
node tools/audit-adsense-a7.mjs --live
```
Le contrôle HTTP ne remplace pas Google Search Console, ni une inspection visuelle.

## Avant de demander un examen
- Ouvrir les guides en navigation privée, sur mobile et PC ; vérifier navigation, images et contenu sans connexion.
- Dans Search Console, inspecter les URL et soumettre sitemap.xml ; vérifier les éventuels blocages et la version canonique.
- Dans AdSense, vérifier la reconnaissance ads.txt et laisser les annonces automatiques désactivées.
- Dans Confidentialité et messages, préparer une CMP certifiée et vérifier son intégration avant toute diffusion. Le code V46 attend un signal TCF ; aucune CMP n'est installée par ce patch.
- Vérifier les informations légales et les traitements de données avec le responsable du site.
- Garder VITE_ADSENSE_ENABLED désactivé jusqu'à approbation et tests. Ne pas cliquer sur ses propres annonces.
- Après corrections effectives, demander un examen dans Sites. L'approbation n'est pas garantie.

## Limites
Les guides sont relativement courts (169 à 435 mots, navigation comprise). Aucun seuil de mots n'est imposé ici ; vérifier leur utilité et enrichir les sujets insuffisants. La racine reste une application React, avec accès documentaire sans JavaScript. Le contrôle ne valide ni le rendu, ni les réponses du serveur, ni le consentement, ni la qualité éditoriale selon Google.
