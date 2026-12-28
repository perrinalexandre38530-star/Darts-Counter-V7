import { androidOptionalMedia } from "../../lib/androidOptionalMedia";
import * as React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { BottomNavIcon } from "../../components/BottomNav";
import type { GuideAction } from "./academyPrivateGuides";
import "./academyMssEdition.css";
import editionPrintCss from "./academyMssEdition.css?inline";
import AcademyTarget from "./AcademyTarget";
import AcademyVisualNotes from "./AcademyVisualNotes";
const lessons = [["Appuis reproductibles", "stance/01.webp", "stance", "Choisis une position confortable derrière l’oche. Lance 3 séries de 4 volées en revenant au même repère. Note les déplacements involontaires du pied avant.", "Garde le pied arrière en soutien, sans forcer un angle précis."], ["Équilibre au lancer", "stance/02.webp", "stance", "Effectue 10 volées vers le secteur 20. Après chaque lancer, observe si ton corps reste stable jusqu’à l’impact.", "Réduis l’inclinaison si tu dois te rattraper."], ["Pression des doigts", "grip/01.webp", "grip", "Compare deux pressions de prise confortables sur 5 volées chacune. Observe les départs irréguliers et conserve la prise la plus reproductible.", "Ne serre pas davantage pour compenser un mauvais impact."], ["Repère de visée", "aim/eye.webp", "aim", "Choisis un point précis dans le grand simple 20. Lance 30 fléchettes avec le même repère visuel et compte les impacts dans la zone.", "Ne modifie qu’un seul repère à la fois."], ["Fluidité du bras", "throw/forearm.webp", "throw", "Effectue 12 volées à un rythme naturel. Observe la continuité du mouvement plutôt que la force du lancer.", "Ne verrouille pas le coude en fin de geste."], ["Accompagnement", "release/follow.webp", "follow", "Lance 10 volées en laissant la main terminer naturellement son mouvement vers la cible. Observe les écarts latéraux.", "Évite de retirer brusquement la main après le lâcher."],
["Orientation du pied avant", "stance/05.webp", "stance", "6 volées avec ton angle habituel.|6 volées avec une légère variation.|Compare le confort et les impacts dans le secteur 20.", "Garde le bassin libre de tension.", "Imposer un angle fixe malgré une gêne.", "Recommence en visant le 19."],
["Appui arrière", "stance/03.webp", "stance", "Place le pied arrière en soutien.|Lance 5 volées sans déplacer les appuis.|Recommence après avoir quitté puis retrouvé l’oche.", "Le pied arrière stabilise sans pousser.", "Se propulser vers la cible.", "Alterner 3 volées au 20 et au 19."],
["Inclinaison maîtrisée", "stance/07.webp", "stance", "Observe ton profil sans fléchette.|Choisis une inclinaison confortable.|Lance 10 volées en conservant cet équilibre.", "Une légère inclinaison suffit si elle est naturelle.", "Se pencher jusqu’à perdre l’équilibre.", "Filme une volée de profil depuis une zone sûre."],
["Contact des doigts", "grip/02.webp", "grip", "Repère les points de contact sur le fût.|Reproduis la prise avant chaque lancer.|Compte les impacts dans le secteur 20 sur 30 fléchettes.", "Utilise les rainures comme repères tactiles.", "Déplacer les doigts pendant l’armement.", "Teste un autre fût à prise comparable."],
["Prise alternative", "grip/04.webp", "grip", "Lance 5 volées avec ta prise habituelle.|Teste une prise confortable différente sur 5 volées.|Compare les résultats sans changer le reste du geste.", "Le nombre de doigts dépend du joueur et du matériel.", "Forcer une prise inconfortable.", "Répète le test lors d’une autre séance."],
["Point précis sur la cible", "aim/target.webp", "aim", "Choisis un point dans le grand simple 20.|Lance 5 volées vers ce point.|Change de secteur et répète 5 volées.", "Fixe un point plutôt que toute la cible.", "Suivre la fléchette des yeux pendant le geste.", "Alterner les secteurs 20 et 19 à chaque volée."],
["Repère du coude", "throw/elbow.webp", "throw", "Observe la position de départ du coude.|Lance 10 volées avec un mouvement naturel.|Compare les écarts verticaux sans bloquer l’articulation.", "Recherche un repère stable, pas une immobilité forcée.", "Verrouiller le coude.", "Réalise 3 gestes à vide avant chaque série."],
["Cadence personnelle", "throw/rhythm.webp", "throw", "Lance 4 volées à ton rythme naturel.|Reproduis la même routine sur 6 volées.|Note les interruptions et les précipitations.", "Une cadence régulière n’est pas nécessairement rapide.", "Accélérer après une mauvaise fléchette.", "Reprendre la routine après une courte pause."],
["Sortie de la fléchette", "release/advance.webp", "release", "Effectue 3 gestes à vide.|Lance 10 volées en observant le relâchement des doigts.|Note les départs qui semblent accrochés.", "Laisse la fléchette quitter la main naturellement.", "Ouvrir brutalement tous les doigts.", "Réduis la vitesse sans modifier volontairement le point de lâcher."],
["Retour à l’oche", "stance/04.webp", "stance", "Quitte la ligne après chaque volée.|Retrouve tes repères sans regarder tes pieds pendant le lancer.|Répète sur 8 volées.", "Observe la stabilité avant de viser.", "Se replacer dans la précipitation.", "Alterner 20 et 19."],
["Relâchement de la main", "grip/03.webp", "grip", "Observe la tension de la main au repos.|Lance 6 volées avec une prise confortable.|Note les départs accrochés.", "Relâche la main entre les volées.", "Forcer l’ouverture des doigts.", "Comparer deux séances."],
["Repère visuel constant", "aim/eye.webp", "aim", "Choisis un point du simple 20.|Lance 8 volées vers ce point.|Compte uniquement les simples 20.", "Conserve le même point de visée.", "Confondre triple et simple dans le bilan.", "Recommence au 19."],
["Transition vers le 19", "aim/target.webp", "aim", "Lance 4 volées au simple 20.|Lance 8 volées au simple 19.|Observe les changements de posture.", "Déplace naturellement ton repère de visée.", "Tordre le poignet pour changer de secteur.", "Inverser les deux secteurs."],
["Amplitude du geste", "throw/forearm.webp", "throw", "Effectue quelques gestes à vide sans douleur.|Lance 8 volées avec une amplitude naturelle.|Observe la répétabilité du mouvement.", "Ne force pas une amplitude maximale.", "Chercher la puissance au détriment du confort.", "Faire une pause entre les séries."],
["Routine avant chaque volée", "throw/rhythm.webp", "throw", "Choisis une routine courte.|Reproduis-la sur 6 volées.|Note les interruptions sans juger le score.", "Une routine doit rester simple.", "Accélérer après un échec.", "Tester la routine avec un objectif de score."],
["Main dans la direction du lancer", "release/follow.webp", "follow", "Lance 8 volées vers le 20.|Observe la direction finale de la main.|Compare les écarts latéraux.", "Laisse le mouvement se terminer naturellement.", "Bloquer volontairement le bras.", "Observer une vidéo prise hors de la zone de lancer."],
["Précision au centre", "aim/target.webp", "aim", "Vise la couronne extérieure du bull.|Lance 10 volées.|Compte les impacts dans le 25 séparément du 50.", "Privilégie un geste régulier.", "Modifier la force à chaque échec.", "Comparer avec une séance au simple 20."],
["Changer de cible sans précipitation", "throw/rhythm.webp", "throw", "Vise les simples de 1 à 20 dans l’ordre.|Avance après chaque simple réussi.|Arrête après 60 fléchettes.", "Reprends tes repères à chaque changement.", "Viser le numéro plutôt que la zone de score.", "Recommencer lors de la prochaine séance."],
["Bilan du geste", "release/follow.webp", "follow", "Lance 10 volées vers le simple 20.|Note un point technique à conserver et un seul à travailler.|Compare avec la prochaine séance.", "Utilise les statistiques comme repères, pas comme jugement.", "Changer tout le geste après une mauvaise séance.", "Consulter les segments parfaits."],
["Le repère S20", "aim/target.webp", "aim", "Choisis un point dans le grand simple 20.|Lance huit volées vers ce point.|Compte les simples et les écarts vers 1 et 5.", "Garde le regard sur le point choisi.", "Compter les triples comme des simples.", "Refais le test au 19."],
["Le repère S19", "aim/target.webp", "aim", "Vise le grand simple 19.|Lance huit volées.|Note les impacts dans 3 et 7.", "Ajuste ton orientation naturellement.", "Forcer le poignet vers le bas.", "Compare avec S20."],
["Trois fléchettes ensemble", "aim/target.webp", "aim", "Lance dix volées au S20.|Compte les volées contenant trois S20.|Observe aussi la distance entre les impacts.", "Un segment commun ne garantit pas un groupement serré.", "Confondre score et dispersion.", "Essaie au S19."],
["Les voisins du 20", "aim/target.webp", "aim", "Vise S20 puis S5 puis S12.|Répète la séquence deux fois.|Avance uniquement après un simple réussi.", "Reprends ton repère à chaque cible.", "Avancer après un triple.", "Inverse la séquence hors moteur."],
["Les secteurs du bas", "aim/target.webp", "aim", "Vise S19, S3 puis S17.|Valide chaque simple avant de changer.|Répète deux cycles.", "Conserve une amplitude confortable.", "Abaisser brutalement le bras.", "Compare les trois secteurs."],
["Traverser la cible", "aim/target.webp", "aim", "Alterne S6, S11 et S14.|Valide chaque simple.|Répète deux cycles.", "Replace ton regard avant d’armer.", "Tourner le poignet seul.", "Ralentis entre les cibles."],
["Répétition à gauche", "aim/target.webp", "aim", "Vise S9 pendant huit volées.|Compte les simples réussis.|Observe les écarts latéraux.", "Choisis un repère dans la zone large.", "Changer de prise après un échec.", "Recommence au S13."],
["Répétition à droite", "aim/target.webp", "aim", "Vise S13 pendant huit volées.|Compte les simples réussis.|Compare les résultats avec S9.", "Laisse le bras suivre la direction choisie.", "Forcer une rotation du tronc.", "Alterne S9 et S13."],
["Horloge des simples", "aim/target.webp", "aim", "Commence au S1.|Avance après chaque simple validé.|Arrête à S20 ou après 60 fléchettes.", "Note le dernier secteur atteint.", "Valider un double à la place du simple.", "Repars du secteur le plus difficile."],
["Triangle de précision", "aim/target.webp", "aim", "Vise S20 puis S19 puis S18.|Avance après chaque réussite.|Réalise trois cycles.", "Prépare le changement avant le geste.", "Précipiter le deuxième lancer.", "Fais une pause entre les cycles."],
["Découverte du centre", "aim/target.webp", "aim", "Vise la couronne extérieure du bull.|Lance six volées.|Compte séparément 25 et 50.", "Garde un geste naturel.", "Ajouter de la force pour viser le centre.", "Passe à huit volées."],
["Centre régulier", "aim/target.webp", "aim", "Lance huit volées au 25.|Note les réussites par série de quatre volées.|Compare les deux séries.", "Ne change pas de matériel pendant le test.", "Comparer des séries de longueurs différentes.", "Répète demain."],
["Centre et périphérie", "aim/target.webp", "aim", "Valide le 25 puis S11.|Reviens au 25 puis vise S6.|Avance uniquement après réussite.", "Reprends ton alignement à chaque changement.", "Oublier la cible demandée.", "Répète le parcours."],
["Le petit centre", "aim/target.webp", "aim", "Vise le centre rouge.|Lance six volées.|Compte uniquement les 50.", "Accepte les écarts sans modifier le geste.", "Compter les 25 comme des 50.", "Passe au test de 30 fléchettes."],
["Deux couronnes", "aim/target.webp", "aim", "Vise le 25 puis le 50.|Change seulement après réussite.|Répète trois cycles.", "Distingue bien les deux zones.", "Changer après un impact incorrect.", "Reviens au test du 25 seul."],
["La première fléchette", "aim/target.webp", "aim", "Lance dix volées au S20.|Note séparément le résultat de la première fléchette.|Compare avec les deux suivantes.", "Prends le temps de t’installer.", "Attribuer tous les écarts au premier lancer.", "Teste au S19."],
["La troisième fléchette", "aim/target.webp", "aim", "Lance dix volées au S19.|Observe la troisième fléchette.|Compare son taux de réussite aux deux premières.", "Conserve ta routine jusqu’au dernier lancer.", "Accélérer pour finir la volée.", "Refais au S20."],
["Repartir après un écart", "aim/target.webp", "aim", "Lance huit volées au S20.|Après un écart, reprends ton repère habituel.|Note si le lancer suivant retrouve la zone.", "Corrige seulement un élément si nécessaire.", "Surcorriger après chaque écart.", "Recommence au S19."],
["Deux séries comparables", "aim/target.webp", "aim", "Lance deux séries de douze fléchettes au S9.|Compte les réussites de chaque série.|Compare les taux.", "Garde les mêmes conditions.", "Comparer uniquement les meilleurs résultats.", "Répète au S13."],
["Cadence sans pression", "aim/target.webp", "aim", "Lance six volées en secteur libre.|Conserve une routine identique.|Note le score et les interruptions.", "La régularité prime sur la vitesse.", "Accélérer pour atteindre le score.", "Passe à 180 points."],
["Maintenir le rythme", "aim/target.webp", "aim", "Lance six volées en secteur libre.|Note chaque total.|Observe les écarts entre volées.", "Respire naturellement entre les lancers.", "Juger la séance sur une seule volée.", "Répète après une pause."],
["Précision sous objectif", "aim/target.webp", "aim", "Choisis tes secteurs de scoring.|Lance six volées maximum.|Compare le total et la stabilité du geste.", "Ne sacrifie pas la technique au score.", "Forcer le lancer en fin de série.", "Réduis l’objectif si nécessaire."],
["Endurance au centre", "aim/target.webp", "aim", "Vise le 25 sur quinze volées maximum.|Observe les résultats par cinq volées.|Fais une pause si la fatigue modifie le geste.", "Arrête en cas de douleur.", "Continuer malgré une gêne.", "Reviens à 30 fléchettes."],
["Cartographier ses réussites", "aim/target.webp", "aim", "Choisis trois simples différents.|Lance cinq volées sur chacun.|Compare les volées de trois impacts identiques.", "Note aussi les secteurs peu travaillés.", "Comparer des volumes différents.", "Change les trois secteurs."],
["Bilan de régularité", "aim/target.webp", "aim", "Reprends les tests S20 et S19 dans les mêmes conditions.|Compare les taux avec ta première séance.|Choisis un objectif pour la prochaine séance.", "Observe plusieurs séances avant de conclure.", "Confondre record et progression durable.", "Répète dans une semaine."],
["Découvrir le T20", "aim/target.webp", "aim", "Vise le milieu du triple 20.|Lance 15 volées maximum.|Compte uniquement les T20.", "Ne change pas de force pour atteindre le triple.", "Confondre secteur 20 et triple 20.", "Recommence au T19."],
["Le triple 19", "aim/target.webp", "aim", "Vise le T19 sur 15 volées maximum.|Note les impacts voisins.|Compare ton taux de réussite au T20.", "Garde une amplitude naturelle.", "Abaisser le bras brusquement.", "Alterne les séances T19 et T20."],
["Le triple 18", "aim/target.webp", "aim", "Vise le T18 sur 12 volées maximum.|Compte les triples réussis.|Observe les écarts vers 1 et 4.", "Fixe la zone avant d’armer.", "Tourner uniquement le poignet.", "Compare avec le T19."],
["Trois T20 dans une volée", "aim/target.webp", "aim", "Lance dix volées au T20.|Compte les volées à 180.|Note aussi les volées avec deux T20.", "Évalue chaque fléchette séparément.", "Accélérer après deux triples.", "Teste trois T19."],
["Le 177", "aim/target.webp", "aim", "Vise T20, T20 puis T19.|Répète sur dix volées.|Compte les combinaisons exactes.", "Prépare le changement de cible.", "Confondre 177 et 180.", "Essaie T20, T19, T20."],
["Le 174", "aim/target.webp", "aim", "Vise T20, T20 puis T18.|Répète dix fois.|Compte les volées à 174 obtenues ainsi.", "Prends le temps de changer de repère.", "Forcer le dernier lancer.", "Essaie T19, T19, T20."],
["Le 171", "aim/target.webp", "aim", "Vise trois T19 par volée.|Répète dix volées.|Compte les volées complètes.", "Conserve ta routine après deux réussites.", "Chercher à corriger un bon geste.", "Compare avec trois T18."],
["Deux cycles de triples", "aim/target.webp", "aim", "Vise T20, T19 puis T18.|Avance uniquement après réussite.|Réalise deux cycles en 24 fléchettes maximum.", "Reprends la visée à chaque changement.", "Avancer après un simple.", "Passe à trois cycles."],
["Trois cycles de triples", "aim/target.webp", "aim", "Enchaîne T20, T19 et T18.|Valide trois cycles en 36 fléchettes maximum.|Note le secteur le plus coûteux.", "Reste patient sur le secteur difficile.", "Sauter une cible.", "Recommence après une pause."],
["Changer après un obstacle", "aim/target.webp", "aim", "Vise T20 avec la première fléchette.|Si elle gêne réellement l’accès, vise T19.|Note les décisions sur dix volées.", "Choisis une zone dégagée.", "Changer systématiquement après un simple.", "Teste le T18 comme alternative."],
["Scoring de départ", "throw/rhythm.webp", "throw", "Lance six volées en secteur libre.|Additionne les points.|Compare au seuil de 120.", "Privilégie les zones maîtrisées.", "Ne compter que les triples.", "Vise 180 points."],
["Objectif 180 cumulé", "throw/rhythm.webp", "throw", "Lance six volées maximum.|Additionne tous les impacts valides.|Cherche 180 points cumulés.", "Un total de 180 ne signifie pas une volée parfaite.", "Confondre total et record de volée.", "Passe à 300 points."],
["Sprint 300", "throw/rhythm.webp", "throw", "Joue au maximum 18 fléchettes.|Additionne les scores.|Cherche 300 points.", "Garde une cadence confortable.", "Précipiter les dernières fléchettes.", "Compare deux tentatives."],
["Cadence 450", "throw/rhythm.webp", "throw", "Joue au maximum 21 fléchettes.|Vise 450 points cumulés.|Note les volées faibles.", "Reviens à ta routine après un écart.", "Modifier la prise en cours de série.", "Rejoue le sprint 300."],
["Volume 600", "throw/rhythm.webp", "throw", "Joue dix volées maximum.|Cherche 600 points cumulés.|Note le nombre de fléchettes utilisées.", "Observe la stabilité du score.", "Confondre moyenne et total.", "Compare deux séances."],
["Volume 720", "throw/rhythm.webp", "throw", "Joue douze volées maximum.|Cherche 720 points cumulés.|Observe la fatigue et fais une pause si nécessaire.", "Le confort prime sur le résultat.", "Continuer malgré une douleur.", "Réduis à dix volées."],
["Moyenne sur trois fléchettes", "throw/rhythm.webp", "throw", "Joue dix volées complètes.|Additionne les points.|Divise le total par dix.", "Pour une série incomplète, calcule 3 × points / fléchettes.", "Diviser par les seules fléchettes réussies.", "Compare avec une autre séance."],
["Première fléchette utile", "aim/target.webp", "aim", "Joue dix volées au T20.|Note le score de chaque première fléchette.|Compare avec le total de la volée.", "Reprends tes repères avant chaque volée.", "Juger la volée avant de la finir.", "Teste au T19."],
["Sauver une volée", "throw/rhythm.webp", "throw", "Joue dix volées en secteur libre.|Après un écart, choisis une cible accessible.|Note les scores des deux dernières fléchettes.", "Ne cherche pas à compenser par la force.", "Viser un triple masqué.", "Compare avec une cible fixe."],
["Régularité des volées", "throw/rhythm.webp", "throw", "Joue dix volées complètes.|Note le minimum et le maximum.|Compare les écarts entre deux séances.", "Un record isolé ne mesure pas la régularité.", "Écarter les mauvaises volées du bilan.", "Recommence au T19."],
["Deux séries de scoring", "throw/rhythm.webp", "throw", "Joue six volées au 20.|Joue six volées au 19.|Compare les totaux et les triples.", "Utilise le même nombre de fléchettes.", "Comparer des durées différentes.", "Inverse l’ordre des séries."],
["Le triple sous objectif", "aim/target.webp", "aim", "Cherche dix T20 en 45 fléchettes maximum.|Note les fléchettes nécessaires.|Recommence un autre jour.", "Observe la progression sur plusieurs séances.", "Augmenter la tension à l’approche du but.", "Teste dix T19."],
["Les triples parfaits", "aim/target.webp", "aim", "Joue dix volées sur un triple choisi.|Compte les volées de trois triples identiques.|Consulte les segments parfaits enregistrés.", "Distingue fréquence et nombre brut.", "Compter trois triples de secteurs différents.", "Change de triple."],
["Scoring après une pause", "throw/rhythm.webp", "throw", "Joue six volées.|Fais une courte pause.|Joue six nouvelles volées et compare.", "Retrouve ta routine sans précipitation.", "Changer de matériel entre les séries.", "Inverse les secteurs."],
["Bilan du chapitre scoring", "throw/rhythm.webp", "throw", "Choisis un test de triples et un test de score.|Note les résultats et le nombre de fléchettes.|Fixe un objectif pour la prochaine séance.", "Compare des protocoles identiques.", "Confondre score élevé et précision ciblée.", "Reviens au chapitre groupement."],
["Le double 16", "aim/target.webp", "aim", "Vise le milieu de la bande D16.|Cherche 8 impacts en 30 fléchettes maximum.|Note les simples et les écarts extérieurs.", "Garde une routine identique à celle du scoring.", "Compter un simple comme un double.", "Recommence après une pause."],
["Le double 20", "aim/target.webp", "aim", "Vise le milieu de la bande D20.|Cherche 8 impacts en 30 fléchettes maximum.|Note les simples et les écarts extérieurs.", "Garde une routine identique à celle du scoring.", "Compter un simple comme un double.", "Recommence après une pause."],
["Le double 8", "aim/target.webp", "aim", "Vise le milieu de la bande D8.|Cherche 6 impacts en 24 fléchettes maximum.|Note les simples et les écarts extérieurs.", "Garde une routine identique à celle du scoring.", "Compter un simple comme un double.", "Recommence après une pause."],
["Le double 10", "aim/target.webp", "aim", "Vise le milieu de la bande D10.|Cherche 6 impacts en 24 fléchettes maximum.|Note les simples et les écarts extérieurs.", "Garde une routine identique à celle du scoring.", "Compter un simple comme un double.", "Recommence après une pause."],
["Le double 12", "aim/target.webp", "aim", "Vise le milieu de la bande D12.|Cherche 6 impacts en 24 fléchettes maximum.|Note les simples et les écarts extérieurs.", "Garde une routine identique à celle du scoring.", "Compter un simple comme un double.", "Recommence après une pause."],
["Le double 18", "aim/target.webp", "aim", "Vise le milieu de la bande D18.|Cherche 6 impacts en 24 fléchettes maximum.|Note les simples et les écarts extérieurs.", "Garde une routine identique à celle du scoring.", "Compter un simple comme un double.", "Recommence après une pause."],
["Premiers doubles", "aim/target.webp", "aim", "Lance 24 fléchettes au D12 maximum.|Cherche deux impacts.|Note le nombre de tentatives.", "Privilégie la stabilité.", "Forcer le lancer.", "Essaie D8."],
["Horloge des doubles", "aim/target.webp", "aim", "Commence au D1.|Avance après chaque double réussi.|Arrête au D20 ou après 90 fléchettes.", "Reprends tes repères à chaque secteur.", "Avancer après un simple.", "Reprends les doubles non validés."],
["Chaîne du 40", "aim/target.webp", "aim", "Valide D20 puis D10 puis D5.|Utilise au maximum 18 fléchettes.|Note le secteur le plus difficile.", "Anticipe la division par deux après un simple.", "Confondre chaîne de cibles et checkout réel.", "Répète la chaîne."],
["Chaîne du 32", "aim/target.webp", "aim", "Vise D16, D8, D4, D2 puis D1.|Avance après chaque réussite.|Arrête après 30 fléchettes.", "En match, un S1 sur 2 provoque un bust.", "Continuer la chaîne comme si elle était une seule finition.", "Travaille le double le plus faible."],
["Répétition D16", "aim/target.webp", "aim", "Cherche cinq D16 en 24 fléchettes.|Reprends ta routine avant chaque lancer.|Note les écarts.", "Ne change pas de prise après un échec.", "Accélérer après un raté.", "Compare deux séances."],
["Fermer 32", "aim/target.webp", "aim", "Pars de 32.|Vise D16 et recalcule après chaque impact.|Termine en double en trois fléchettes maximum.", "Un simple intérieur peut laisser un double de secours.", "Ignorer le score restant.", "Répète dix tentatives indépendantes."],
["Fermer 40", "aim/target.webp", "aim", "Pars de 40.|Vise D20 et recalcule après chaque impact.|Termine en double en trois fléchettes maximum.", "Un simple intérieur peut laisser un double de secours.", "Ignorer le score restant.", "Répète dix tentatives indépendantes."],
["Secours après S16", "aim/target.webp", "aim", "Pars de 32.|Si tu touches S16, vise D8.|Recalcule après chaque impact.", "Prépare le plan B avant le lancer.", "Viser encore D16 après S16.", "Simule le même scénario sur 40."],
["Préparer un double sur 41", "aim/target.webp", "aim", "Pars de 41.|Choisis S1 puis D20 ou S9 puis D16.|Recalcule si le simple est manqué.", "Choisis selon tes doubles fiables.", "Oublier la dernière fléchette disponible.", "Compare les deux routes."],
["Le double de secours D8", "aim/target.webp", "aim", "Vise D8 sur 24 fléchettes maximum.|Cherche deux impacts.|Note les simples intérieurs.", "Le D8 est utile après S16 sur 32.", "Changer de geste pour viser plus bas.", "Passe à six impacts."],
["Le double de secours D10", "aim/target.webp", "aim", "Vise D10 sur 24 fléchettes maximum.|Cherche deux impacts.|Observe les écarts.", "Le D10 est utile après S20 sur 40.", "Tourner uniquement le poignet.", "Passe à six impacts."],
["Double sous routine", "aim/target.webp", "aim", "Choisis une routine courte.|Cherche deux D16 en 24 fléchettes.|Note si la routine reste stable.", "Évalue le geste autant que le résultat.", "Allonger la routine après un échec.", "Recommence avec un objectif de huit impacts."],
["Trois doubles dans une volée", "aim/target.webp", "aim", "Lance dix volées au D16.|Compte les volées de trois D16.|Observe aussi les impacts isolés.", "Ce test mesure la répétition, pas une finition X01.", "Arrêter la volée après le premier double.", "Essaie au D20."],
["Double après changement de cible", "aim/target.webp", "aim", "Vise le bull intérieur puis T20 puis D20.|Avance après chaque réussite.|Limite la série à 12 fléchettes.", "Repositionne ton regard avant chaque lancer.", "Confondre la séquence avec un checkout.", "Recommence après une pause."],
["Comparer D16 et D20", "aim/target.webp", "aim", "Lance 30 fléchettes sur chaque double.|Calcule les deux taux de réussite.|Répète le test un autre jour.", "Compare des volumes identiques.", "Conclure après une seule volée.", "Ajoute D12."],
["Double après une pause", "aim/target.webp", "aim", "Lance cinq volées au D18.|Fais une courte pause.|Lance cinq autres volées et compare les taux.", "Retrouve tes repères sans précipitation.", "Modifier la prise après la pause.", "Essaie le D12."],
["Éviter le bust", "aim/target.webp", "aim", "Pars de 32 et joue des tentatives de trois fléchettes.|Arrête la volée si tu dépasses, laisses 1 ou atteins zéro sans double.|Repars de 32 après chaque tentative.", "En double-out, le bust annule la volée.", "Continuer après un bust.", "Teste 40."],
["Pression de la dernière fléchette", "aim/target.webp", "aim", "Simule dix tentatives avec une seule fléchette au D20.|Note les réussites sur dix.|Reprends la routine entre les essais.", "Traite chaque tentative indépendamment.", "Précipiter le lancer décisif.", "Recommence au D16."],
["Bilan des doubles", "aim/target.webp", "aim", "Choisis deux doubles fiables et un double faible.|Effectue 24 tentatives sur chacun.|Note les taux et fixe un objectif pour la prochaine séance.", "Compare les mêmes conditions au prochain bilan.", "Confondre taux de réussite et nombre brut de touches.", "Reviens à l’horloge."],
["Fermer 24", "aim/target.webp", "aim", "Pars de 24 en double-out.|Annonce la route D12 avant de lancer.|Joue dix tentatives indépendantes de trois fléchettes maximum et recalcule après chaque impact.", "Si S12, vise D6.", "Poursuivre la route initiale malgré un impact différent.", "Compare le taux de réussite sur deux séances identiques."],
["Sortie 52", "aim/target.webp", "aim", "Pars de 52 en double-out.|Annonce la route S20 → D16 avant de lancer.|Joue dix tentatives indépendantes de trois fléchettes maximum et recalcule après chaque impact.", "S12 → D20 est une alternative.", "Poursuivre la route initiale malgré un impact différent.", "Compare le taux de réussite sur deux séances identiques."],
["Sortie 61", "aim/target.webp", "aim", "Pars de 61 en double-out.|Annonce la route T15 → D8 avant de lancer.|Joue dix tentatives indépendantes de trois fléchettes maximum et recalcule après chaque impact.", "S11 → Bull50 reste possible.", "Poursuivre la route initiale malgré un impact différent.", "Compare le taux de réussite sur deux séances identiques."],
["Sortie 72", "aim/target.webp", "aim", "Pars de 72 en double-out.|Annonce la route T16 → D12 avant de lancer.|Joue dix tentatives indépendantes de trois fléchettes maximum et recalcule après chaque impact.", "T20 → D6 est une alternative.", "Poursuivre la route initiale malgré un impact différent.", "Compare le taux de réussite sur deux séances identiques."],
["Sortie 81", "aim/target.webp", "aim", "Pars de 81 en double-out.|Annonce la route T19 → D12 avant de lancer.|Joue dix tentatives indépendantes de trois fléchettes maximum et recalcule après chaque impact.", "T15 → D18 est une alternative.", "Poursuivre la route initiale malgré un impact différent.", "Compare le taux de réussite sur deux séances identiques."],
["Sortie 85", "aim/target.webp", "aim", "Pars de 85 en double-out.|Annonce la route T15 → D20 avant de lancer.|Joue dix tentatives indépendantes de trois fléchettes maximum et recalcule après chaque impact.", "T19 → D14 est une alternative.", "Poursuivre la route initiale malgré un impact différent.", "Compare le taux de réussite sur deux séances identiques."],
["Sortie 96", "aim/target.webp", "aim", "Pars de 96 en double-out.|Annonce la route T20 → D18 avant de lancer.|Joue dix tentatives indépendantes de trois fléchettes maximum et recalcule après chaque impact.", "T16 → S16 → D16 est possible.", "Poursuivre la route initiale malgré un impact différent.", "Compare le taux de réussite sur deux séances identiques."],
["Sortie 100", "aim/target.webp", "aim", "Pars de 100 en double-out.|Annonce la route T20 → D20 avant de lancer.|Joue dix tentatives indépendantes de trois fléchettes maximum et recalcule après chaque impact.", "Après S20, il reste 80.", "Poursuivre la route initiale malgré un impact différent.", "Compare le taux de réussite sur deux séances identiques."],
["Sortie 101", "aim/target.webp", "aim", "Pars de 101 en double-out.|Annonce la route T20 → S9 → D16 avant de lancer.|Joue dix tentatives indépendantes de trois fléchettes maximum et recalcule après chaque impact.", "Après S20, T19 → D12.", "Poursuivre la route initiale malgré un impact différent.", "Compare le taux de réussite sur deux séances identiques."],
["Sortie 121", "aim/target.webp", "aim", "Pars de 121 en double-out.|Annonce la route T20 → T11 → D14 avant de lancer.|Joue dix tentatives indépendantes de trois fléchettes maximum et recalcule après chaque impact.", "T20 → T15 → D8 est possible.", "Poursuivre la route initiale malgré un impact différent.", "Compare le taux de réussite sur deux séances identiques."],
["Sortie 125", "aim/target.webp", "aim", "Pars de 125 en double-out.|Annonce la route Bull25 → T20 → D20 avant de lancer.|Joue dix tentatives indépendantes de trois fléchettes maximum et recalcule après chaque impact.", "T20 → T15 → D10 est possible.", "Poursuivre la route initiale malgré un impact différent.", "Compare le taux de réussite sur deux séances identiques."],
["Sortie 164", "aim/target.webp", "aim", "Pars de 164 en double-out.|Annonce la route T20 → T18 → Bull50 avant de lancer.|Joue dix tentatives indépendantes de trois fléchettes maximum et recalcule après chaque impact.", "T19 → T19 → Bull50 est aussi possible.", "Poursuivre la route initiale malgré un impact différent.", "Compare le taux de réussite sur deux séances identiques."],
["Sortie 167", "aim/target.webp", "aim", "Pars de 167 en double-out.|Annonce la route T20 → T19 → Bull50 avant de lancer.|Joue dix tentatives indépendantes de trois fléchettes maximum et recalcule après chaque impact.", "Les deux triples peuvent être inversés.", "Poursuivre la route initiale malgré un impact différent.", "Compare le taux de réussite sur deux séances identiques."],
["Le Big Fish", "aim/target.webp", "aim", "Pars de 170 en double-out.|Annonce la route T20 → T20 → Bull50 avant de lancer.|Joue dix tentatives indépendantes de trois fléchettes maximum et recalcule après chaque impact.", "Un simple 20 initial rend la sortie impossible en deux darts.", "Poursuivre la route initiale malgré un impact différent.", "Compare le taux de réussite sur deux séances identiques."],
["Plan B sur 50", "aim/target.webp", "aim", "Pars de 50 en double-out.|Annonce la route Bull50 avant de lancer.|Joue dix tentatives indépendantes de trois fléchettes maximum et recalcule après chaque impact.", "Après Bull25, S9 → D8.", "Poursuivre la route initiale malgré un impact différent.", "Compare le taux de réussite sur deux séances identiques."],
["Plan B sur 100", "aim/target.webp", "aim", "Pars de 100 en double-out.|Annonce la route T20 → D20 avant de lancer.|Joue dix tentatives indépendantes de trois fléchettes maximum et recalcule après chaque impact.", "Après S20, T20 → D10 ; après T5, T15 → D20.", "Poursuivre la route initiale malgré un impact différent.", "Compare le taux de réussite sur deux séances identiques."],
["Plan B sur 101", "aim/target.webp", "aim", "Pars de 101 en double-out.|Annonce la route T20 → S9 → D16 avant de lancer.|Joue dix tentatives indépendantes de trois fléchettes maximum et recalcule après chaque impact.", "Après S20, T19 → D12.", "Poursuivre la route initiale malgré un impact différent.", "Compare le taux de réussite sur deux séances identiques."],
["Choisir son double sur 41", "aim/target.webp", "aim", "Pars de 41 en double-out.|Annonce la route S9 → D16 avant de lancer.|Joue dix tentatives indépendantes de trois fléchettes maximum et recalcule après chaque impact.", "S1 → D20 est une alternative.", "Poursuivre la route initiale malgré un impact différent.", "Compare le taux de réussite sur deux séances identiques."],
["Fermer 2", "aim/target.webp", "aim", "Pars de 2.|Vise D1 sur dix tentatives indépendantes.|Arrête la volée après un S1 ou un dépassement.", "Le score 1 est impossible à fermer en double-out.", "Continuer après un bust.", "Compare avec D2."],
["Placement à 169", "aim/target.webp", "aim", "Pars de 169.|Cherche T19 puis T20 pour laisser 52.|Si le premier triple manque, recalcule le placement.", "169 ne se ferme pas en trois fléchettes.", "Chercher une sortie impossible.", "Teste un placement depuis 168."],
["Les bogey numbers", "aim/target.webp", "aim", "Identifie 169, 168, 166, 165, 163, 162 et 159.|Choisis un placement pour chacun.|Vérifie le reste avant la dernière fléchette.", "Ces scores ne sont pas finissables en trois fléchettes en double-out.", "Confondre placement et finition.", "Travaille aussi les scores supérieurs à 170."],
["Gérer le bust", "aim/target.webp", "aim", "Pars de 24.|Simule S20 puis S3 : il reste 1.|Repars de 24 à la volée suivante.", "Un reste de 1 annule la volée en double-out.", "Conserver les points de la volée annulée.", "Teste un dépassement sur 24."],
["Placement sur 62", "aim/target.webp", "aim", "Pars de 62 avec une fléchette en main.|Vise S20 pour laisser 42 ou T10 pour laisser 32.|Compare les risques selon tes points forts.", "Un placement doit tenir compte des secteurs voisins.", "Supposer que le triple sera toujours atteint.", "Teste S10 pour laisser 52."],
["Dernière fléchette sur 50", "aim/target.webp", "aim", "Simule dix tentatives avec une seule fléchette sur Bull50.|Compte les réussites.|Reprends la routine entre les essais.", "Le bull intérieur est un double valable en steel double-out.", "Compter le 25 comme une finition.", "Compare avec D20."],
["Bilan des finitions", "aim/target.webp", "aim", "Choisis 52, 81 et 125.|Joue dix tentatives par score.|Compare les taux de sortie et les causes des échecs.", "Sépare les erreurs de calcul des erreurs de précision.", "Comparer des volumes différents.", "Reprends les deux scores les moins réussis."],
["Routine d’avant-match", "aim/target.webp", "aim", "Prépare tes fléchettes et vérifie tes repères.|Effectue 5 volées libres puis 5 volées sur tes doubles préférés.|Note ton état de préparation.", "Garde une routine courte et familière.", "Changer de matériel juste avant le match.", "Répète avant une séance chronométrée."],
["Respiration naturelle", "aim/target.webp", "aim", "Avant chaque volée, relâche les épaules.|Respire naturellement puis lance sans retenir volontairement ton souffle.|Observe la tension sur 10 volées.", "Ne force pas la respiration.", "Bloquer le souffle pour viser.", "Compare deux séances."],
["Concentration sur une cible", "aim/target.webp", "aim", "Choisis un point dans le S20.|Joue 10 volées en ramenant ton attention sur ce point avant chaque lancer.|Compte les impacts dans le secteur.", "Un repère simple suffit.", "Penser au résultat pendant le geste.", "Recommence au S19."],
["Revenir après une distraction", "aim/target.webp", "aim", "Joue 5 volées.|Interromps la séance une minute.|Reprends avec ta routine et joue 5 volées.", "Reviens au geste présent.", "Accélérer pour rattraper le temps.", "Compare les deux séries."],
["Accepter une mauvaise volée", "aim/target.webp", "aim", "Joue 10 volées de scoring.|Après une volée faible, nomme un seul repère technique.|Reprends sans chercher à compenser.", "Une volée ne définit pas ton niveau.", "Forcer le lancer suivant.", "Note la moyenne des volées suivantes."],
["Objectif de processus", "aim/target.webp", "aim", "Choisis un repère de posture.|Joue 30 fléchettes en évaluant sa répétabilité.|Note le respect du repère indépendamment du score.", "Évalue ce que tu contrôles.", "Changer de repère à chaque écart.", "Choisis ensuite un repère de prise."],
["Dernière fléchette décisive", "aim/target.webp", "aim", "Place-toi à 32 avec une seule fléchette.|Répète 15 fois et compte les D16.|Reprends ta routine entre les essais.", "Traite chaque essai comme un nouveau départ.", "Lancer précipitamment.", "Teste le D20."],
["Pression progressive", "aim/target.webp", "aim", "Joue trois séries de 6 volées.|Fixe un objectif réaliste à partir de la première série.|Essaie de le reproduire dans les deux suivantes.", "Adapte l’objectif à ton niveau.", "Augmenter systématiquement la difficulté.", "Compare les trois scores."],
["Rituel de reprise", "aim/target.webp", "aim", "Après chaque volée, récupère les fléchettes lorsque la zone est libre.|Reviens à l’oche avec le même repère.|Répète sur 12 volées.", "Distingue récupération et préparation.", "Préparer le geste en marchant.", "Teste après une pause."],
["Scoring sous observation", "aim/target.webp", "aim", "Invite un partenaire à observer depuis une zone sûre.|Joue 10 volées sans modifier ta routine.|Compare avec une série seul.", "Garde ton attention sur la cible.", "Chercher à impressionner.", "Inverse les rôles."],
["Simulation de retard", "aim/target.webp", "aim", "Imagine un adversaire à 40 alors que tu es à 100.|Joue une tentative de sortie en trois fléchettes.|Répète dix fois et note les sorties.", "Choisis une route réalisable.", "Tenter un score spectaculaire inutile.", "Commence à 81."],
["Simulation d’avance", "aim/target.webp", "aim", "Imagine un adversaire à 200 et toi à 62.|Joue dix tentatives de finition.|Note les placements si la sortie échoue.", "Prépare le prochain double sans négliger la sortie.", "Relâcher toute concentration.", "Teste à 72."],
["Duel de régularité", "aim/target.webp", "aim", "Avec un partenaire, alterne dix volées de scoring chacun.|Calcule les moyennes sur trois fléchettes.|Compare aussi la dispersion des scores.", "Respecte le rythme de chacun.", "Comparer uniquement la meilleure volée.", "Rejoue une seconde série."],
["Match contre un bot", "aim/target.webp", "aim", "Dans X01, choisis un bot de niveau proche du tien.|Joue un 501 double-out.|Note moyenne et tentatives aux doubles.", "Choisis un adversaire adapté.", "Changer le niveau en fonction d’une seule manche.", "Rejoue contre le même bot."],
["Préparer un match long", "aim/target.webp", "aim", "Simule un X01 au meilleur de cinq manches.|Garde la même routine au début de chaque leg.|Compare tes performances entre les manches.", "Prévois des pauses raisonnables entre les matchs.", "Accélérer en fin de match.", "Compare avec un meilleur de trois."],
["Gérer une manche perdue", "aim/target.webp", "aim", "Joue un duel X01.|Après une manche perdue, identifie un point contrôlable.|Reprends la manche suivante sans modifier toute ta technique.", "Sépare résultat et qualité du geste.", "Ruminer le score précédent.", "Note le premier tour suivant."],
["Gérer une manche gagnée", "aim/target.webp", "aim", "Joue plusieurs manches X01.|Après chaque victoire, reprends tes repères habituels.|Observe la première volée de la manche suivante.", "La routine reste utile après une réussite.", "Se déconcentrer après un checkout.", "Compare les premières volées."],
["Défi de précision", "aim/target.webp", "aim", "Choisis un challenge adapté à ton niveau.|Effectue trois tentatives avec une pause courte.|Compare les résultats et le respect de la routine.", "Privilégie la répétabilité.", "Multiplier les essais sans analyse.", "Change de challenge à la séance suivante."],
["Pression sur le bull", "aim/target.webp", "aim", "Joue 15 essais d’une fléchette vers le bull intérieur.|Compte les bull50 séparément des 25.|Reprends ta routine avant chaque essai.", "Vise un point précis.", "Compter le 25 comme un bull50.", "Compare avec une série de trois fléchettes."],
["Décision sous pression", "aim/target.webp", "aim", "Prépare dix scores de finition entre 41 et 100.|Annonce une route avant chaque volée.|Recalcule après chaque impact différent du plan.", "Le calcul précède le geste.", "Continuer une route devenue impossible.", "Limite-toi à deux fléchettes."],
["Journal de compétition", "aim/target.webp", "aim", "Après un match, note moyenne, doubles et ressenti.|Identifie une réussite et un axe de travail.|Choisis un exercice pour la prochaine séance.", "Appuie-toi sur plusieurs matchs.", "Tirer une conclusion définitive d’un seul résultat.", "Compare trois matchs."],
["Échauffement personnalisé", "aim/target.webp", "aim", "Choisis trois exercices courts : simples, scoring et doubles.|Effectue un volume identique avant deux matchs.|Compare ton confort au départ.", "Évite de te fatiguer avant de jouer.", "Transformer l’échauffement en séance intensive.", "Adapte le volume selon le temps disponible."],
["Récupération entre matchs", "aim/target.webp", "aim", "Après un match, quitte l’oche et détends les mains.|Hydrate-toi et reprends lorsque tu es prêt.|Effectue quelques lancers de reprise si le règlement le permet.", "Respecte les horaires et ton confort.", "Enchaîner malgré une douleur.", "Note les pauses utiles."],
["Plan de progression", "aim/target.webp", "aim", "Consulte tes résultats récents.|Choisis un objectif mesurable de scoring et un de doubles.|Programme trois séances puis compare les résultats.", "Fixe des objectifs réalistes.", "Ne travailler que ses secteurs favoris.", "Réévalue après une semaine."],
["Bilan des 150 fiches", "aim/target.webp", "aim", "Reprends un exercice de chacun des six chapitres.|Note les résultats et les repères techniques utiles.|Construis une prochaine séance autour de deux priorités.", "Compare des protocoles identiques.", "Confondre record et niveau habituel.", "Refais le bilan après plusieurs séances."]] as const;
const practice: Record<number,{action:GuideAction;label:string;goal:string}> = {
  4:{action:{kind:"exercise",id:"s20_12_hits"},label:"Groupement S20",goal:"12 simples 20 en 24 fléchettes"},
  12:{action:{kind:"exercise",id:"s20_12_hits"},label:"Groupement S20",goal:"12 simples 20 en 24 fléchettes"},
  18:{action:{kind:"exercise",id:"s20_12_hits"},label:"Groupement S20",goal:"12 simples 20 en 24 fléchettes"},
  19:{action:{kind:"exercise",id:"s19_10_hits"},label:"Groupement S19",goal:"10 simples 19 en 24 fléchettes"},
  21:{action:{kind:"exercise",id:"score_300_18"},label:"Sprint 300",goal:"300 points en 18 fléchettes"},
  23:{action:{kind:"exercise",id:"bull_10_hits"},label:"Précision 25",goal:"10 impacts dans le 25 en 30 fléchettes"},
  24:{action:{kind:"exercise",id:"clock_singles"},label:"Horloge précision",goal:"S1 à S20 dans l’ordre, 60 fléchettes maximum"},
  25:{action:{kind:"perfect"},label:"Perfect Segments",goal:"Consulter les volées parfaites enregistrées"},

26:{"action": {"kind": "exercise", "id": "s20_12_hits"}, "label": "Le repère S20", "goal": "12 simples en 24 fléchettes"},
27:{"action": {"kind": "exercise", "id": "s19_10_hits"}, "label": "Le repère S19", "goal": "10 simples en 24 fléchettes"},
28:{"action": {"kind": "perfect"}, "label": "Perfect Segments", "goal": "Volées parfaites"},
29:{"action": {"kind": "exercise", "id": "foundation_singles_north"}, "label": "Les voisins du 20", "goal": "Deux cycles S20, S5, S12 en 24 fléchettes"},
30:{"action": {"kind": "exercise", "id": "foundation_singles_south"}, "label": "Les secteurs du bas", "goal": "Deux cycles S19, S3, S17 en 24 fléchettes"},
31:{"action": {"kind": "exercise", "id": "foundation_switch"}, "label": "Traverser la cible", "goal": "Deux cycles S6, S11, S14 en 24 fléchettes"},
32:{"action": {"kind": "exercise", "id": "foundation_repeat_s9"}, "label": "Répétition à gauche", "goal": "6 S9 en 24 fléchettes"},
33:{"action": {"kind": "exercise", "id": "foundation_repeat_s13"}, "label": "Répétition à droite", "goal": "6 S13 en 24 fléchettes"},
34:{"action": {"kind": "exercise", "id": "clock_singles"}, "label": "Horloge des simples", "goal": "S1 à S20 en 60 fléchettes"},
35:{"action": {"kind": "exercise", "id": "precision_20_19_18"}, "label": "Triangle de précision", "goal": "Trois cycles S20, S19, S18 en 27 fléchettes"},
36:{"action": {"kind": "exercise", "id": "foundation_bull"}, "label": "Découverte du centre", "goal": "3 impacts à 25 en 18 fléchettes"},
37:{"action": {"kind": "exercise", "id": "foundation_bull_5"}, "label": "Centre régulier", "goal": "5 impacts à 25 en 24 fléchettes"},
38:{"action": {"kind": "exercise", "id": "foundation_bull_switch"}, "label": "Centre et périphérie", "goal": "25, S11, 25, S6 en 24 fléchettes"},
39:{"action": {"kind": "exercise", "id": "dbull_3_hits"}, "label": "Le petit centre", "goal": "3 centres à 50 en 18 fléchettes"},
40:{"action": {"kind": "exercise", "id": "bull_dbull_chain"}, "label": "Deux couronnes", "goal": "Trois cycles 25 puis 50 en 24 fléchettes"},
41:{"action": {"kind": "exercise", "id": "s20_12_hits"}, "label": "La première fléchette", "goal": "Test complémentaire S20"},
42:{"action": {"kind": "exercise", "id": "s19_10_hits"}, "label": "La troisième fléchette", "goal": "Test complémentaire S19"},
43:{"action": {"kind": "exercise", "id": "s20_12_hits"}, "label": "Repartir après un écart", "goal": "Test complémentaire S20"},
44:{"action": {"kind": "exercise", "id": "foundation_repeat_s9"}, "label": "Deux séries comparables", "goal": "6 S9 en 24 fléchettes"},
45:{"action": {"kind": "exercise", "id": "foundation_score_120"}, "label": "Cadence sans pression", "goal": "120 points en 18 fléchettes"},
46:{"action": {"kind": "exercise", "id": "foundation_score_180"}, "label": "Maintenir le rythme", "goal": "180 points en 18 fléchettes"},
47:{"action": {"kind": "exercise", "id": "score_300_18"}, "label": "Précision sous objectif", "goal": "300 points en 18 fléchettes"},
48:{"action": {"kind": "exercise", "id": "bull_15_hits"}, "label": "Endurance au centre", "goal": "15 impacts à 25 en 45 fléchettes"},
49:{"action": {"kind": "perfect"}, "label": "Perfect Segments", "goal": "Consulter les segments parfaits"},
50:{"action": {"kind": "perfect"}, "label": "Perfect Segments", "goal": "Consulter les segments parfaits"},
51:{"action": {"kind": "exercise", "id": "t20_10_hits"}, "label": "T20", "goal": "10 T20 en 45 fléchettes"},
52:{"action": {"kind": "exercise", "id": "t19_10_hits"}, "label": "T19", "goal": "10 T19 en 45 fléchettes"},
53:{"action": {"kind": "exercise", "id": "t18_8_hits"}, "label": "T18", "goal": "8 T18 en 36 fléchettes"},
54:{"action": {"kind": "perfect"}, "label": "Perfect Segments", "goal": "Consulter les volées parfaites enregistrées"},
55:{"action": {"kind": "exercise", "id": "power_triplets"}, "label": "Triples de puissance", "goal": "Deux cycles T20, T19, T18 en 24 fléchettes"},
56:{"action": {"kind": "exercise", "id": "power_triplets"}, "label": "Triples de puissance", "goal": "Deux cycles T20, T19, T18 en 24 fléchettes"},
57:{"action": {"kind": "perfect"}, "label": "Perfect Segments", "goal": "Consulter les volées parfaites enregistrées"},
58:{"action": {"kind": "exercise", "id": "power_triplets"}, "label": "Triples de puissance", "goal": "Deux cycles T20, T19, T18 en 24 fléchettes"},
59:{"action": {"kind": "exercise", "id": "switch_20_19_18"}, "label": "Switch triples", "goal": "Trois cycles T20, T19, T18 en 36 fléchettes"},
60:{"action": {"kind": "exercise", "id": "switch_20_19_18"}, "label": "Switch triples", "goal": "Trois cycles T20, T19, T18 en 36 fléchettes"},
61:{"action": {"kind": "exercise", "id": "foundation_score_120"}, "label": "Scoring 120", "goal": "120 points en 18 fléchettes"},
62:{"action": {"kind": "exercise", "id": "foundation_score_180"}, "label": "Scoring 180", "goal": "180 points en 18 fléchettes"},
63:{"action": {"kind": "exercise", "id": "score_300_18"}, "label": "Sprint 300", "goal": "300 points en 18 fléchettes"},
64:{"action": {"kind": "exercise", "id": "score_450_21"}, "label": "Cadence 450", "goal": "450 points en 21 fléchettes"},
65:{"action": {"kind": "exercise", "id": "score_600_30"}, "label": "Volume 600", "goal": "600 points en 30 fléchettes"},
66:{"action": {"kind": "exercise", "id": "score_720_36"}, "label": "Volume 720", "goal": "720 points en 36 fléchettes"},
67:{"action": {"kind": "exercise", "id": "score_600_30"}, "label": "Volume 600", "goal": "600 points en 30 fléchettes"},
68:{"action": {"kind": "exercise", "id": "t20_10_hits"}, "label": "T20", "goal": "10 T20 en 45 fléchettes"},
69:{"action": {"kind": "exercise", "id": "score_300_18"}, "label": "Sprint 300", "goal": "300 points en 18 fléchettes"},
70:{"action": {"kind": "exercise", "id": "score_600_30"}, "label": "Volume 600", "goal": "600 points en 30 fléchettes"},
71:{"action": {"kind": "exercise", "id": "score_720_36"}, "label": "Volume 720", "goal": "720 points en 36 fléchettes"},
72:{"action": {"kind": "exercise", "id": "t20_10_hits"}, "label": "T20", "goal": "10 T20 en 45 fléchettes"},
73:{"action": {"kind": "perfect"}, "label": "Perfect Segments", "goal": "Consulter les volées parfaites enregistrées"},
74:{"action": {"kind": "exercise", "id": "score_720_36"}, "label": "Volume 720", "goal": "720 points en 36 fléchettes"},
75:{"action": {"kind": "exercise", "id": "score_450_21"}, "label": "Cadence 450", "goal": "450 points en 21 fléchettes"},
76:{"action": {"kind": "exercise", "id": "d16_8_hits"}, "label": "D16", "goal": "8 D16 en 30 fléchettes"},
77:{"action": {"kind": "exercise", "id": "d20_8_hits"}, "label": "D20", "goal": "8 D20 en 30 fléchettes"},
78:{"action": {"kind": "exercise", "id": "d8_6_hits"}, "label": "D8", "goal": "6 D8 en 24 fléchettes"},
79:{"action": {"kind": "exercise", "id": "d10_6_hits"}, "label": "D10", "goal": "6 D10 en 24 fléchettes"},
80:{"action": {"kind": "exercise", "id": "d12_6_hits"}, "label": "D12", "goal": "6 D12 en 24 fléchettes"},
81:{"action": {"kind": "exercise", "id": "d18_6_hits"}, "label": "D18", "goal": "6 D18 en 24 fléchettes"},
82:{"action": {"kind": "exercise", "id": "foundation_d12"}, "label": "D12 découverte", "goal": "2 D12 en 24 fléchettes"},
83:{"action": {"kind": "exercise", "id": "double_clock"}, "label": "Horloge des doubles", "goal": "D1 à D20 en 90 fléchettes"},
84:{"action": {"kind": "exercise", "id": "double_core_route"}, "label": "Chaîne D20 D10 D5", "goal": "Trois doubles en 18 fléchettes"},
85:{"action": {"kind": "finish"}, "label": "FINISH DO", "goal": "Travailler les sorties et corrections"},
86:{"action": {"kind": "exercise", "id": "repeat_d16_5"}, "label": "Répétition D16", "goal": "5 D16 en 24 fléchettes"},
87:{"action": {"kind": "exercise", "id": "checkout_32"}, "label": "Checkout 32", "goal": "Fermer 32 en 3 fléchettes"},
88:{"action": {"kind": "exercise", "id": "checkout_40"}, "label": "Checkout 40", "goal": "Fermer 40 en 3 fléchettes"},
89:{"action": {"kind": "exercise", "id": "checkout_do_recovery_32"}, "label": "Plan B D16", "goal": "Fermer 32 en 3 fléchettes"},
90:{"action": {"kind": "exercise", "id": "checkout_do_41"}, "label": "FINISH DO 41", "goal": "Fermer 41 en 3 fléchettes"},
91:{"action": {"kind": "exercise", "id": "foundation_d8"}, "label": "D8 découverte", "goal": "2 D8 en 24 fléchettes"},
92:{"action": {"kind": "exercise", "id": "foundation_d10"}, "label": "D10 découverte", "goal": "2 D10 en 24 fléchettes"},
93:{"action": {"kind": "exercise", "id": "foundation_d16"}, "label": "D16 découverte", "goal": "2 D16 en 24 fléchettes"},
94:{"action": {"kind": "perfect"}, "label": "Perfect Segments", "goal": "Consulter les volées parfaites"},
95:{"action": {"kind": "exercise", "id": "bull_t20_d20"}, "label": "Bull T20 D20", "goal": "Valider la séquence en 12 fléchettes"},
96:{"action": {"kind": "progress"}, "label": "Progression", "goal": "Consulter les résultats enregistrés"},
97:{"action": {"kind": "exercise", "id": "d18_6_hits"}, "label": "D18", "goal": "6 D18 en 24 fléchettes"},
98:{"action": {"kind": "exercise", "id": "checkout_32"}, "label": "Checkout 32", "goal": "Fermer 32 en 3 fléchettes"},
99:{"action": {"kind": "finish"}, "label": "FINISH DO", "goal": "Entraînement complémentaire aux finitions"},
100:{"action": {"kind": "progress"}, "label": "Progression", "goal": "Consulter les résultats enregistrés"},
101:{"action": {"kind": "exercise", "id": "checkout_24"}, "label": "Checkout 24", "goal": "Fermer 24 en trois fléchettes maximum"},
102:{"action": {"kind": "exercise", "id": "checkout_52"}, "label": "Checkout 52", "goal": "Fermer 52 en trois fléchettes maximum"},
103:{"action": {"kind": "exercise", "id": "checkout_61"}, "label": "Checkout 61", "goal": "Fermer 61 en trois fléchettes maximum"},
104:{"action": {"kind": "exercise", "id": "checkout_72"}, "label": "Checkout 72", "goal": "Fermer 72 en trois fléchettes maximum"},
105:{"action": {"kind": "exercise", "id": "checkout_81"}, "label": "Checkout 81", "goal": "Fermer 81 en trois fléchettes maximum"},
106:{"action": {"kind": "exercise", "id": "checkout_do_85"}, "label": "Checkout 85", "goal": "Fermer 85 en trois fléchettes maximum"},
107:{"action": {"kind": "exercise", "id": "checkout_do_96"}, "label": "Checkout 96", "goal": "Fermer 96 en trois fléchettes maximum"},
108:{"action": {"kind": "exercise", "id": "checkout_100"}, "label": "Checkout 100", "goal": "Fermer 100 en trois fléchettes maximum"},
109:{"action": {"kind": "exercise", "id": "checkout_do_101"}, "label": "Checkout 101", "goal": "Fermer 101 en trois fléchettes maximum"},
110:{"action": {"kind": "exercise", "id": "checkout_121"}, "label": "Checkout 121", "goal": "Fermer 121 en trois fléchettes maximum"},
111:{"action": {"kind": "exercise", "id": "checkout_do_125"}, "label": "Checkout 125", "goal": "Fermer 125 en trois fléchettes maximum"},
112:{"action": {"kind": "exercise", "id": "checkout_do_164"}, "label": "Checkout 164", "goal": "Fermer 164 en trois fléchettes maximum"},
113:{"action": {"kind": "exercise", "id": "checkout_do_167"}, "label": "Checkout 167", "goal": "Fermer 167 en trois fléchettes maximum"},
114:{"action": {"kind": "exercise", "id": "checkout_do_170"}, "label": "Checkout 170", "goal": "Fermer 170 en trois fléchettes maximum"},
115:{"action": {"kind": "exercise", "id": "checkout_do_recovery_50"}, "label": "Checkout 50", "goal": "Fermer 50 en trois fléchettes maximum"},
116:{"action": {"kind": "exercise", "id": "checkout_do_recovery_100"}, "label": "Checkout 100", "goal": "Fermer 100 en trois fléchettes maximum"},
117:{"action": {"kind": "exercise", "id": "checkout_do_recovery_101"}, "label": "Checkout 101", "goal": "Fermer 101 en trois fléchettes maximum"},
118:{"action": {"kind": "exercise", "id": "checkout_do_41"}, "label": "Checkout 41", "goal": "Fermer 41 en trois fléchettes maximum"},
119:{"action": {"kind": "finish"}, "label": "FINISH DO", "goal": "Outil complémentaire de finition"},
120:{"action": {"kind": "finish"}, "label": "FINISH DO", "goal": "Outil complémentaire de finition"},
121:{"action": {"kind": "finish"}, "label": "FINISH DO", "goal": "Outil complémentaire de finition"},
122:{"action": {"kind": "finish"}, "label": "FINISH DO", "goal": "Outil complémentaire de finition"},
123:{"action": {"kind": "finish"}, "label": "FINISH DO", "goal": "Outil complémentaire de finition"},
124:{"action": {"kind": "finish"}, "label": "FINISH DO", "goal": "Outil complémentaire de finition"},
125:{"action": {"kind": "progress"}, "label": "Progression", "goal": "Consulter les résultats enregistrés"},
126:{"action": {"kind": "program"}, "label": "Programme", "goal": "Outil complémentaire pour poursuivre le travail et consulter les résultats selon le mode."},
127:{"action": {"kind": "sessions"}, "label": "Séances", "goal": "Outil complémentaire pour poursuivre le travail et consulter les résultats selon le mode."},
128:{"action": {"kind": "exercise", "id": "s20_12_hits"}, "label": "Le repère S20", "goal": "12 simples en 24 fléchettes"},
129:{"action": {"kind": "sessions"}, "label": "Séances", "goal": "Outil complémentaire pour poursuivre le travail et consulter les résultats selon le mode."},
130:{"action": {"kind": "exercise", "id": "score_300_18"}, "label": "Précision sous objectif", "goal": "300 points en 18 fléchettes"},
131:{"action": {"kind": "sessions"}, "label": "Séances", "goal": "Outil complémentaire pour poursuivre le travail et consulter les résultats selon le mode."},
132:{"action": {"kind": "exercise", "id": "checkout_32"}, "label": "Checkout 32", "goal": "Fermer 32 en 3 fléchettes"},
133:{"action": {"kind": "exercise", "id": "score_300_18"}, "label": "Précision sous objectif", "goal": "300 points en 18 fléchettes"},
134:{"action": {"kind": "sessions"}, "label": "Séances", "goal": "Outil complémentaire pour poursuivre le travail et consulter les résultats selon le mode."},
135:{"action": {"kind": "exercise", "id": "score_600_30"}, "label": "Volume 600", "goal": "600 points en 30 fléchettes"},
136:{"action": {"kind": "exercise", "id": "checkout_100"}, "label": "Checkout 100", "goal": "Fermer 100 en trois fléchettes maximum"},
137:{"action": {"kind": "finish"}, "label": "FINISH DO", "goal": "Outil complémentaire pour poursuivre le travail et consulter les résultats selon le mode."},
138:{"action": {"kind": "progress"}, "label": "Progression", "goal": "Outil complémentaire pour poursuivre le travail et consulter les résultats selon le mode."},
139:{"action": {"kind": "progress"}, "label": "Progression", "goal": "Outil complémentaire pour poursuivre le travail et consulter les résultats selon le mode."},
140:{"action": {"kind": "progress"}, "label": "Progression", "goal": "Outil complémentaire pour poursuivre le travail et consulter les résultats selon le mode."},
141:{"action": {"kind": "progress"}, "label": "Progression", "goal": "Outil complémentaire pour poursuivre le travail et consulter les résultats selon le mode."},
142:{"action": {"kind": "progress"}, "label": "Progression", "goal": "Outil complémentaire pour poursuivre le travail et consulter les résultats selon le mode."},
143:{"action": {"kind": "challenges"}, "label": "Challenges", "goal": "Outil complémentaire pour poursuivre le travail et consulter les résultats selon le mode."},
144:{"action": {"kind": "finish"}, "label": "FINISH DO", "goal": "Outil complémentaire pour poursuivre le travail et consulter les résultats selon le mode."},
145:{"action": {"kind": "finish"}, "label": "FINISH DO", "goal": "Outil complémentaire pour poursuivre le travail et consulter les résultats selon le mode."},
146:{"action": {"kind": "progress"}, "label": "Progression", "goal": "Outil complémentaire pour poursuivre le travail et consulter les résultats selon le mode."},
147:{"action": {"kind": "program"}, "label": "Programme", "goal": "Outil complémentaire pour poursuivre le travail et consulter les résultats selon le mode."},
148:{"action": {"kind": "sessions"}, "label": "Séances", "goal": "Outil complémentaire pour poursuivre le travail et consulter les résultats selon le mode."},
149:{"action": {"kind": "program"}, "label": "Programme", "goal": "Outil complémentaire pour poursuivre le travail et consulter les résultats selon le mode."},
150:{"action": {"kind": "progress"}, "label": "Progression", "goal": "Outil complémentaire pour poursuivre le travail et consulter les résultats selon le mode."}
};
const lessonLevels = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 2, 2, 2, 2, 3, 3, 3, 2, 2, 2, 3, 3, 3, 3, 3, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 2, 2, 2, 2, 2, 3, 3, 2, 2, 2, 3, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 2, 2, 2, 1, 1, 1, 1, 3] as const;
const lessonMetrics: readonly {darts:number|null;criterion:string}[] = [
 {
  "darts": 36,
  "criterion": "Repères retrouvés sur 12 volées"
 },
 {
  "darts": 30,
  "criterion": "Volées terminées sans déséquilibre"
 },
 {
  "darts": 30,
  "criterion": "Comparer les départs irréguliers des deux prises"
 },
 {
  "darts": 30,
  "criterion": "Impacts dans la zone choisie / 30"
 },
 {
  "darts": 36,
  "criterion": "Volées au geste fluide / 12"
 },
 {
  "darts": 30,
  "criterion": "Écarts latéraux observés"
 },
 {
  "darts": 36,
  "criterion": "Comparer confort et impacts des deux angles"
 },
 {
  "darts": null,
  "criterion": "Appuis stables avant et après replacement"
 },
 {
  "darts": 30,
  "criterion": "Volées sans perte d’équilibre / 10"
 },
 {
  "darts": 30,
  "criterion": "Impacts secteur 20 / 30"
 },
 {
  "darts": 30,
  "criterion": "Comparer les deux prises sur 5 volées chacune"
 },
 {
  "darts": 30,
  "criterion": "Comparer les impacts des deux secteurs"
 },
 {
  "darts": 30,
  "criterion": "Écarts verticaux et stabilité du repère"
 },
 {
  "darts": 30,
  "criterion": "Interruptions sur 10 volées"
 },
 {
  "darts": 30,
  "criterion": "Départs accrochés / 30"
 },
 {
  "darts": 24,
  "criterion": "Replacements stables / 8"
 },
 {
  "darts": 18,
  "criterion": "Départs accrochés / 18"
 },
 {
  "darts": 24,
  "criterion": "S20 / 24"
 },
 {
  "darts": 36,
  "criterion": "Comparer posture au 20 et au 19"
 },
 {
  "darts": 24,
  "criterion": "Gestes reproductibles / 24"
 },
 {
  "darts": 18,
  "criterion": "Routines respectées / 6"
 },
 {
  "darts": 24,
  "criterion": "Écarts latéraux sur 8 volées"
 },
 {
  "darts": 30,
  "criterion": "Bull25 et Bull50 séparés"
 },
 {
  "darts": 60,
  "criterion": "Dernier simple validé sur 20"
 },
 {
  "darts": 30,
  "criterion": "Un point acquis et un axe de travail"
 },
 {
  "darts": 24,
  "criterion": "S20 / 24 et écarts 1/5"
 },
 {
  "darts": 24,
  "criterion": "S19 / 24 et écarts 3/7"
 },
 {
  "darts": 30,
  "criterion": "Volées de trois S20 / 10"
 },
 {
  "darts": null,
  "criterion": "Deux cycles complets"
 },
 {
  "darts": null,
  "criterion": "Deux cycles complets"
 },
 {
  "darts": null,
  "criterion": "Deux cycles complets"
 },
 {
  "darts": 24,
  "criterion": "S9 / 24"
 },
 {
  "darts": 24,
  "criterion": "S13 / 24"
 },
 {
  "darts": 60,
  "criterion": "Dernier simple validé sur 20"
 },
 {
  "darts": null,
  "criterion": "Trois cycles complets"
 },
 {
  "darts": 18,
  "criterion": "Bull25 et Bull50 séparés"
 },
 {
  "darts": 24,
  "criterion": "Comparer les deux séries de 12"
 },
 {
  "darts": null,
  "criterion": "Quatre cibles validées dans l’ordre"
 },
 {
  "darts": 18,
  "criterion": "Bull50 / 18"
 },
 {
  "darts": null,
  "criterion": "Trois cycles 25 puis 50"
 },
 {
  "darts": 30,
  "criterion": "Taux S20 première fléchette et suivantes"
 },
 {
  "darts": 30,
  "criterion": "Taux S19 troisième fléchette et précédentes"
 },
 {
  "darts": 24,
  "criterion": "Retours dans la zone après un écart"
 },
 {
  "darts": 24,
  "criterion": "Comparer les taux sur 12 fléchettes"
 },
 {
  "darts": 18,
  "criterion": "Total et interruptions sur 6 volées"
 },
 {
  "darts": 18,
  "criterion": "Écart entre les totaux des volées"
 },
 {
  "darts": 18,
  "criterion": "Total sur 18 fléchettes"
 },
 {
  "darts": 45,
  "criterion": "Bull25 par série de 15 fléchettes"
 },
 {
  "darts": 45,
  "criterion": "Volées de trois simples identiques par secteur"
 },
 {
  "darts": 48,
  "criterion": "Comparer les taux S20 et S19"
 },
 {
  "darts": 45,
  "criterion": "T20 / fléchettes lancées"
 },
 {
  "darts": 45,
  "criterion": "T19 / fléchettes lancées"
 },
 {
  "darts": 36,
  "criterion": "T18 / fléchettes lancées"
 },
 {
  "darts": 30,
  "criterion": "Volées à 180 / 10"
 },
 {
  "darts": 30,
  "criterion": "Combinaisons exactes à 177 / 10"
 },
 {
  "darts": 30,
  "criterion": "Combinaisons exactes à 174 / 10"
 },
 {
  "darts": 30,
  "criterion": "Volées à 171 / 10"
 },
 {
  "darts": 24,
  "criterion": "Deux cycles en 24 fléchettes"
 },
 {
  "darts": 36,
  "criterion": "Trois cycles en 36 fléchettes"
 },
 {
  "darts": 30,
  "criterion": "Décisions de changement justifiées"
 },
 {
  "darts": 18,
  "criterion": "120 points en 18 fléchettes"
 },
 {
  "darts": 18,
  "criterion": "180 points en 18 fléchettes"
 },
 {
  "darts": 18,
  "criterion": "300 points en 18 fléchettes"
 },
 {
  "darts": 21,
  "criterion": "450 points en 21 fléchettes"
 },
 {
  "darts": 30,
  "criterion": "600 points en 30 fléchettes"
 },
 {
  "darts": 36,
  "criterion": "720 points en 36 fléchettes"
 },
 {
  "darts": 30,
  "criterion": "Total divisé par 10"
 },
 {
  "darts": 30,
  "criterion": "Score première fléchette et total de volée"
 },
 {
  "darts": 30,
  "criterion": "Score des deux dernières fléchettes"
 },
 {
  "darts": 30,
  "criterion": "Écart maximum moins minimum"
 },
 {
  "darts": 36,
  "criterion": "Comparer les totaux au 20 et au 19"
 },
 {
  "darts": 45,
  "criterion": "10 T20 en 45 fléchettes"
 },
 {
  "darts": 30,
  "criterion": "Volées de trois triples identiques / 10"
 },
 {
  "darts": 36,
  "criterion": "Comparer les deux séries de six volées"
 },
 {
  "darts": null,
  "criterion": "Un objectif de triples et un de scoring"
 },
 {
  "darts": 30,
  "criterion": "8 D16 en 30 fléchettes"
 },
 {
  "darts": 30,
  "criterion": "8 D20 en 30 fléchettes"
 },
 {
  "darts": 24,
  "criterion": "6 D8 en 24 fléchettes"
 },
 {
  "darts": 24,
  "criterion": "6 D10 en 24 fléchettes"
 },
 {
  "darts": 24,
  "criterion": "6 D12 en 24 fléchettes"
 },
 {
  "darts": 24,
  "criterion": "6 D18 en 24 fléchettes"
 },
 {
  "darts": 24,
  "criterion": "2 D12 en 24 fléchettes"
 },
 {
  "darts": 90,
  "criterion": "Dernier double validé sur 20"
 },
 {
  "darts": 18,
  "criterion": "Trois doubles en 18 fléchettes"
 },
 {
  "darts": 30,
  "criterion": "Cinq doubles en 30 fléchettes"
 },
 {
  "darts": 24,
  "criterion": "5 D16 en 24 fléchettes"
 },
 {
  "darts": 3,
  "criterion": "Sortie valide en trois fléchettes"
 },
 {
  "darts": 3,
  "criterion": "Sortie valide en trois fléchettes"
 },
 {
  "darts": 3,
  "criterion": "Recalcul correct après S16"
 },
 {
  "darts": 3,
  "criterion": "Route valide vers D20 ou D16"
 },
 {
  "darts": 24,
  "criterion": "2 D8 en 24 fléchettes"
 },
 {
  "darts": 24,
  "criterion": "2 D10 en 24 fléchettes"
 },
 {
  "darts": 24,
  "criterion": "2 D16 et routine stable"
 },
 {
  "darts": 30,
  "criterion": "Volées de trois D16 / 10"
 },
 {
  "darts": 12,
  "criterion": "Trois cibles en 12 fléchettes"
 },
 {
  "darts": 60,
  "criterion": "Comparer les taux D16 et D20"
 },
 {
  "darts": 30,
  "criterion": "Comparer les deux séries D18"
 },
 {
  "darts": null,
  "criterion": "Identifier chaque bust correctement"
 },
 {
  "darts": 10,
  "criterion": "D20 réussis / 10"
 },
 {
  "darts": 72,
  "criterion": "Taux des trois doubles choisis"
 },
 {
  "darts": 30,
  "criterion": "Sorties double-out réussies / 10"
 },
 {
  "darts": 30,
  "criterion": "Sorties double-out réussies / 10"
 },
 {
  "darts": 30,
  "criterion": "Sorties double-out réussies / 10"
 },
 {
  "darts": 30,
  "criterion": "Sorties double-out réussies / 10"
 },
 {
  "darts": 30,
  "criterion": "Sorties double-out réussies / 10"
 },
 {
  "darts": 30,
  "criterion": "Sorties double-out réussies / 10"
 },
 {
  "darts": 30,
  "criterion": "Sorties double-out réussies / 10"
 },
 {
  "darts": 30,
  "criterion": "Sorties double-out réussies / 10"
 },
 {
  "darts": 30,
  "criterion": "Sorties double-out réussies / 10"
 },
 {
  "darts": 30,
  "criterion": "Sorties double-out réussies / 10"
 },
 {
  "darts": 30,
  "criterion": "Sorties double-out réussies / 10"
 },
 {
  "darts": 30,
  "criterion": "Sorties double-out réussies / 10"
 },
 {
  "darts": 30,
  "criterion": "Sorties double-out réussies / 10"
 },
 {
  "darts": 30,
  "criterion": "Sorties double-out réussies / 10"
 },
 {
  "darts": 30,
  "criterion": "Sorties double-out réussies / 10"
 },
 {
  "darts": 30,
  "criterion": "Sorties double-out réussies / 10"
 },
 {
  "darts": 30,
  "criterion": "Sorties double-out réussies / 10"
 },
 {
  "darts": 30,
  "criterion": "Sorties double-out réussies / 10"
 },
 {
  "darts": 10,
  "criterion": "D1 réussis / 10"
 },
 {
  "darts": null,
  "criterion": "Reste jouable après placement"
 },
 {
  "darts": null,
  "criterion": "Sept bogeys identifiés et placements proposés"
 },
 {
  "darts": null,
  "criterion": "Bust identifié et score initial restauré"
 },
 {
  "darts": 1,
  "criterion": "Reste pair choisi et risque expliqué"
 },
 {
  "darts": 10,
  "criterion": "Bull50 réussis / 10"
 },
 {
  "darts": 90,
  "criterion": "Taux de sortie pour chacun des trois scores"
 },
 {
  "darts": 30,
  "criterion": "État de préparation et routine réalisée"
 },
 {
  "darts": 30,
  "criterion": "Volées sans tension excessive / 10"
 },
 {
  "darts": 30,
  "criterion": "Impacts secteur 20 / 30"
 },
 {
  "darts": 30,
  "criterion": "Routine retrouvée après la pause"
 },
 {
  "darts": 30,
  "criterion": "Reprise sans compensation après une volée faible"
 },
 {
  "darts": 30,
  "criterion": "Respect du repère / 30"
 },
 {
  "darts": 15,
  "criterion": "D16 réussis / 15"
 },
 {
  "darts": 54,
  "criterion": "Comparer les trois séries de six volées"
 },
 {
  "darts": 36,
  "criterion": "Routine respectée / 12"
 },
 {
  "darts": null,
  "criterion": "Comparer scoring seul et observé"
 },
 {
  "darts": 30,
  "criterion": "Sorties de 100 / 10"
 },
 {
  "darts": 30,
  "criterion": "Sorties de 62 et placements / 10"
 },
 {
  "darts": 30,
  "criterion": "Moyenne et dispersion des deux joueurs"
 },
 {
  "darts": null,
  "criterion": "Moyenne et tentatives aux doubles"
 },
 {
  "darts": null,
  "criterion": "Comparer les performances par manche"
 },
 {
  "darts": null,
  "criterion": "Un point contrôlable après une défaite"
 },
 {
  "darts": null,
  "criterion": "Score de la première volée après victoire"
 },
 {
  "darts": null,
  "criterion": "Comparer trois tentatives"
 },
 {
  "darts": 15,
  "criterion": "Bull50 réussis / 15"
 },
 {
  "darts": 30,
  "criterion": "Routes annoncées et recalculs corrects"
 },
 {
  "darts": null,
  "criterion": "Une réussite et un axe de travail"
 },
 {
  "darts": null,
  "criterion": "Comparer le confort avant deux matchs"
 },
 {
  "darts": null,
  "criterion": "Reprise confortable dans le respect du règlement"
 },
 {
  "darts": null,
  "criterion": "Comparer les résultats de trois séances"
 },
 {
  "darts": null,
  "criterion": "Deux priorités pour la prochaine séance"
 }
];
const levelNames = ["Tous", "Découverte", "Intermédiaire", "Avancé"] as const;
const normalizeSearch = (value:string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
 const chapters=["Technique du lancer","Groupement et régularité","Triples et scoring","Doubles et précision","Finitions et stratégie","Mental et compétition"];
export default function AcademyMssEdition({onAction}:{onAction:(a:GuideAction)=>void}){
 const [index,setIndex]=React.useState(0);
 const [reading,setReading]=React.useState(false);
 const [menuChapter,setMenuChapter]=React.useState(1);
 const [menuPage,setMenuPage]=React.useState(0);
 const [query,setQuery]=React.useState("");
 const [level,setLevel]=React.useState(0);
 const readingRef=React.useRef<HTMLDivElement>(null);
 const [printBusy,setPrintBusy]=React.useState(false);
 const [printError,setPrintError]=React.useState("");
 function renderLesson(index:number){
 const [title,img,tab,protocol,tip]=lessons[index]!;
 const training=practice[index+1];
 const metrics=lessonMetrics[index]!;
 const minutes=metrics.darts===null?null:[Math.max(2,Math.ceil(metrics.darts/6)+2),Math.max(3,Math.ceil(metrics.darts/3)+3)];
 const chapter=Math.floor(index/25)+1;
 const details: readonly string[]=lessons[index]!;
 const steps=protocol.includes("|")?protocol.split("|"):protocol.split(/\.\s+/).map(step=>step.endsWith(".")?step:step+".");
 return <section className="mssEdition"><header><small>MSS SCORING · AWENA ACADEMY</small><h2>{chapters[chapter-1]}</h2><p>Édition MSS · chapitre {chapter} · fiche {index+1}/150</p></header>
 <article><h3>{title}</h3><div className="mssEditionMeta"><strong>{levelNames[lessonLevels[index]??1]}</strong><span>Fiche {index+1} / {lessons.length}</span></div><img src={androidOptionalMedia("/awena/academy/"+img)} alt={"Awena — "+title}/><small className="mssEditionIllustration">Illustration technique de référence</small><AcademyTarget lesson={index+1}/><AcademyVisualNotes lesson={index+1}/><section className="mssEditionMetrics" aria-label="Objectifs et volume de la fiche"><h4>OBJECTIF &amp; PROGRESSION</h4><div className="mssEditionMetricsGrid"><div><small>Volume de la fiche</small><strong>{metrics.darts===null?"Variable":`${metrics.darts} darts (repère)`}</strong></div><div><small>Durée indicative</small><strong>{minutes?`${minutes[0]}–${minutes[1]} min`:"Selon le protocole"}</strong></div></div><p><strong>Indicateur à relever :</strong> {metrics.criterion}</p><small>Compare ce résultat à ta prochaine séance dans les mêmes conditions. Durée estimée hors pauses ; le protocole ci-dessous fait référence.</small></section><h4>À pratiquer</h4><ol className="mssEditionSteps">{steps.map((step,i)=><li key={i}>{step}</li>)}</ol><div className="mssEditionNotes"><aside><strong>Conseil Awena</strong><p>{tip}</p></aside><aside className="warning"><strong>Erreur fréquente</strong><p>{details[5]||"Modifier plusieurs paramètres du geste à la fois."}</p></aside><aside className="variant"><strong>Variante</strong><p>{details[6]||"Répète le protocole lors de la prochaine séance et compare tes observations."}</p></aside></div><button type="button" onClick={()=>onAction({kind:"technique",tab})}>OUVRIR LA TECHNIQUE MSS ›</button>{training&&<section className="mssEditionPractice"><h4>PASSER À LA PRATIQUE · MSS</h4><strong>{training.label}</strong><p>{training.goal}</p><small>Outil complémentaire : son protocole peut différer de la fiche.</small><button type="button" onClick={()=>onAction(training.action)}>OUVRIR {training.label.toUpperCase()} ›</button></section>}<div className="mssEditionPaging"><button type="button" disabled={index===0} onClick={()=>setIndex(i=>i-1)}>‹ Précédente</button><button type="button" disabled={index===lessons.length-1} onClick={()=>setIndex(i=>i+1)}>Suivante ›</button></div></article>
 </section>;
 }
 async function printLesson(wholeChapter=false, wholeGuide=false){
  const source=readingRef.current?.querySelector(".mssEdition");
  if((!source&&!wholeChapter&&!wholeGuide)||printBusy)return;
  setPrintBusy(true);setPrintError("");
  const frame=document.createElement("iframe");
  frame.title="Impression de la fiche MSS";
  frame.style.cssText="position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0";
  document.body.appendChild(frame);
  let root: ReturnType<typeof createRoot>|undefined;
  try{
   const doc=frame.contentDocument,win=frame.contentWindow;
   if(!doc||!win)throw new Error("Impression indisponible.");
   doc.open();doc.write("<!doctype html><html lang='fr'><head><meta charset='utf-8'></head><body></body></html>");doc.close();
   const selectedChapter=reading?Math.floor(index/25)+1:menuChapter;
   doc.title=wholeGuide?"MSS Awena — 150 exercices":wholeChapter?`MSS Awena — Chapitre ${selectedChapter}`:`MSS Awena — Fiche ${index+1}`;
   const style=doc.createElement("style");
   style.textContent=editionPrintCss+`
    @page{size:A4;margin:12mm}
    html,body{margin:0;background:white;color:#14263c;font:11pt Arial,sans-serif}
    *{box-sizing:border-box;print-color-adjust:exact;-webkit-print-color-adjust:exact}
    .mssEdition{margin:0;overflow:visible}
    .mssEdition article>img{max-height:85mm}
    .mssEditionTarget svg{max-width:65mm}
    .mssVisualNotes svg{max-width:90mm}
    .mssEdition button,.mssEditionPaging{display:none!important}
    .mssEdition header,.mssEditionMetrics,.mssEditionTarget,.mssVisualNotes,.mssEditionNotes aside,.mssEditionSteps li{break-inside:avoid}
    h2,h3,h4{break-after:avoid}
    .mssChapterPrint>.mssEdition{break-before:page}
    .mssPrintFront{break-after:page;padding:12mm;color:#10263e;background:#f7f1e4}
    .mssPrintCover{background:#10263e;color:white;border:2px solid #c7a052;min-height:230mm;display:flex;flex-direction:column;justify-content:center;text-align:center;gap:8mm}
    .mssPrintCover img{width:100%;max-height:105mm;object-fit:contain}
    .mssPrintFront h1{font-size:30pt;margin:0}
    .mssPrintFront h2{color:#806522}
    .mssPrintCover h2,.mssPrintCover small{color:#e2c47b}
    .mssPrintContents li{padding:1.5mm 0;border-bottom:1px solid #d8cbb0;break-inside:avoid}
    .mssPrintChapter{break-before:page;padding:15mm;background:#f7f1e4;border-top:4px solid #c7a052}
    .mssPrintChapter h1{font-size:28pt}
    .mssPrintChapter+.mssEdition{break-before:page}
    .mssPrintContents+.mssPrintChapter{break-before:auto}
   `;
   doc.head.appendChild(style);
   if(wholeChapter||wholeGuide){
    const mount=doc.createElement("div");
    mount.className="mssChapterPrint";
    doc.body.appendChild(mount);
    root=createRoot(mount);
    const selected=wholeGuide?chapters.map((_,i)=>i):[selectedChapter-1];
    flushSync(()=>root!.render(<>
      <section className="mssPrintFront mssPrintCover">
        <small>MSS SCORING · AWENA ACADEMY</small>
        <h1>150 exercices d’entraînement</h1>
        <img src={androidOptionalMedia("/awena/academy/stance/01.webp")} alt="Awena"/>
        <h2>{wholeGuide?"Guide complet":`Chapitre ${selectedChapter} · ${chapters[selectedChapter-1]}`}</h2>
        <p>Édition originale MSS · {wholeGuide?lessons.length:25} fiches</p>
      </section>
      <section className="mssPrintFront mssPrintContents">
        <h1>Sommaire</h1>
        <p>Les numéros renvoient aux fiches, non aux pages physiques.</p>
        {selected.map(c=><section key={c}><h2>{c+1} · {chapters[c]}</h2><ol start={c*25+1}>{lessons.slice(c*25,c*25+25).map((l,i)=><li key={i}>{l[0]}</li>)}</ol></section>)}
      </section>
      {selected.map(c=><React.Fragment key={c}>
        <section className="mssPrintChapter"><small>AWENA ACADEMY · CHAPITRE {c+1}</small><h1>{chapters[c]}</h1><p>Fiches {c*25+1} à {(c+1)*25}</p></section>
        {lessons.slice(c*25,c*25+25).map((_,i)=><React.Fragment key={i}>{renderLesson(c*25+i)}</React.Fragment>)}
      </React.Fragment>)}
    </>));
   }else if(source){
    doc.body.appendChild(doc.importNode(source,true));
   }
   const images=Array.from(doc.body.querySelectorAll("img"));
   images.forEach(img=>{const src=img.getAttribute("src");if(src)img.src=new URL(src,document.baseURI).href;img.loading="eager";});
   await Promise.all(images.map(img=>img.decode()));
   await doc.fonts.ready;
   win.focus();win.print();
  }catch{setPrintError("Impossible de préparer l’impression. Vérifie le chargement des illustrations et réessaie.");}
  finally{setPrintBusy(false);setTimeout(()=>{root?.unmount();frame.remove();},120000);}
 }

 React.useEffect(()=>{if(reading)readingRef.current?.scrollIntoView({block:"start"});},[reading,index]);
 const filtering=Boolean(query.trim())||level!==0;
 const matches=lessons.map((l,i)=>({l,i})).filter(({l,i})=>(level===0||lessonLevels[i]===level)&&(!query.trim()||normalizeSearch(`${i+1} ${l[0]} ${practice[i+1]?.label??""}`).includes(normalizeSearch(query.trim()))));
 const chapter=Math.floor(index/25)+1;
 const rows=filtering?matches:matches.filter(({i})=>Math.floor(i/25)===menuChapter-1);
 const pages=Math.max(1,Math.ceil(rows.length/5));
 const safePage=Math.min(menuPage,pages-1);
 if(!reading)return <section className="mssGuideExerciseMenu">
 <div className="mssGuideToolbar"><strong>150 EXERCICES · SOMMAIRE</strong><button type="button" disabled={printBusy||filtering} onClick={()=>void printLesson(true)}>{printBusy?"PRÉPARATION…":"PDF DU CHAPITRE"}</button><button type="button" disabled={printBusy} onClick={()=>void printLesson(false,true)}>PDF COMPLET</button></div>{printError&&<p role="alert">{printError}</p>}
 <div className="mssGuideExerciseFilters"><input aria-label="Rechercher une fiche" type="search" value={query} onChange={e=>{setQuery(e.target.value);setMenuPage(0);}} placeholder="Rechercher un exercice"/><select aria-label="Niveau" value={level} onChange={e=>{setLevel(Number(e.target.value));setMenuPage(0);}}>{levelNames.map((name,i)=><option key={name} value={i}>{name}</option>)}</select></div>
 <div className="mssGuideSplit">
 {!filtering&&<aside className="mssGuideChapters"><select aria-label="Chapitre" value={menuChapter} onChange={e=>{setMenuChapter(Number(e.target.value));setMenuPage(0);}}>{chapters.map((name,i)=><option key={name} value={i+1}>{i+1} · {name}</option>)}</select><div className="mssGuideChapterTiles">{chapters.map((name,i)=><button type="button" key={name} aria-pressed={menuChapter===i+1} onClick={()=>{setMenuChapter(i+1);setMenuPage(0);}}>{i+1} · {name}</button>)}</div></aside>}
 <div className="mssGuideResults">
 <div className="mssGuideList mssAcademyLessonGrid">{rows.slice(safePage*5,safePage*5+5).map(({l,i})=><button type="button" key={i} className="mssAcademyLessonTile" onClick={()=>{setIndex(i);setReading(true);}}><span className="mssAcademyLessonRail"><span className="mssAcademyLessonIcon"><BottomNavIcon name="games" size={20}/></span></span><span className="mssAcademyLessonInfo"><strong>{i+1} · {l[0]}</strong><small>{levelNames[lessonLevels[i]??1]}</small></span><span className="mssAcademyLessonArrow">›</span></button>)}</div>
 {!rows.length&&<p>Aucun exercice trouvé.</p>}
 <nav className="mssAcademyPager" aria-label="Pages du sommaire"><button type="button" disabled={safePage===0} onClick={()=>setMenuPage(safePage-1)}>‹</button><span>{safePage+1} / {pages} · {rows.length} fiches</span><button type="button" disabled={safePage+1>=pages} onClick={()=>setMenuPage(safePage+1)}>›</button></nav>
 </div></div></section>;
 return <div className="mssGuideReading" ref={readingRef}><div className="mssGuideToolbar"><button type="button" onClick={()=>{setMenuChapter(chapter);setMenuPage(Math.floor((index%25)/5));setQuery("");setLevel(0);setReading(false);}}>‹ SOMMAIRE</button><small>{index+1} / {lessons.length}</small><button type="button" disabled={printBusy} onClick={()=>void printLesson()}>{printBusy?"PRÉPARATION…":"IMPRIMER / PDF"}</button></div>{printError&&<p role="alert">{printError}</p>}{renderLesson(index)}</div>;
}
