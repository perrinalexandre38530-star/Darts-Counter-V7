import React from "react";
import awenaConseils from "../../assets/president/awena_conseils.webp";
import { CRICKET_VARIANT_RULES } from "../../lib/cricketVariantRules";

const tips = {
  classic: [
    "Ferme les objectifs 15 à 20 et BULL en trois marques.",
    "Choisis JOUEURS ou ÉQUIPES avant de régler le match.",
    "En individuel, choisis DUEL ou MULTI. En équipes, le Cricket actuel reste en 2 contre 2.",
    "Vérifie tes profils et tes bots IA avant de lancer.",
    "Une fois une cible fermée, marque dessus tant qu'un adversaire l'a encore ouverte.",
    "Adapte la limite des volées de trois fléchettes à la durée souhaitée.",
    "Choisis ton départ et le mode de saisie préféré.",
    "Vérifie le récapitulatif et la liste des participants avant de jouer.",
  ],
  extended: [
    "TACTICS : neuf objectifs à fermer en trois marques chacun.",
    "Le mode individuel n'impose pas de plafond de joueurs.",
    "DUEL pour deux joueurs, MULTI pour un nombre libre de participants.",
    "Le tableau de marques accueille tous les profils sélectionnés.",
    "Un double ou un triple compte aussi une marque dans sa catégorie.",
    "Les objectifs DOUBLE, TRIPLE et BULL demandent chacun trois marques pour être fermés.",
    "DBULL50 : choisis entre +2 BULL ou +1 DOUBLE si BULL est encore ouvert.",
    "Vérifie les neuf cibles, puis démarre la partie.",
  ],
  cut_throat: [
    "En CUT-THROAT, tu cherches à donner des points à tes adversaires.",
    "Deux camps ou une partie individuelle : sélectionne d'abord les participants.",
    "Les équipes du Cricket utilisent actuellement le format 2 contre 2.",
    "Complète la sélection des profils avant le lancement.",
    "Les points vont aux adversaires qui n'ont pas fermé la cible.",
    "Une limite de volées plus longue offre davantage d’occasions de retourner la situation.",
    "Choisis l'ordre de départ puis le mode de saisie.",
    "Vérifie le tableau de départ avant de jouer.",
  ],
  no_score: [
    "CRICKET SANS POINTS : seule la fermeture des sept cibles compte.",
    "Sélectionne JOUEURS ou ÉQUIPES avant de composer le match.",
    "Choisis DUEL ou MULTI en individuel.",
    "Vérifie la sélection des profils et bots.",
    "Aucun point ne s'ajoute : ferme simplement 15 à 20 et BULL.",
    "Une limite de volées plus large facilite les parties équilibrées.",
    "Conserve l'ordre sélectionné ou tire au sort le premier joueur.",
    "L'objectif est de fermer toutes les cibles : vérifie le récapitulatif.",
  ],
};
type Variant = keyof typeof tips;
export default function MssCricketAwenaTip({step,stepName,quick=false,variant="classic"}:{step?:number;stepName?:string;quick?:boolean;variant?:string}) {
  const [index,setIndex]=React.useState(0);
  React.useEffect(()=>{if(!quick)return;const id=window.setInterval(()=>setIndex(x=>(x+1)%5),5000);return()=>window.clearInterval(id)},[quick]);
  const list = tips[(variant in tips ? variant : "classic") as Variant];
  const rule = CRICKET_VARIANT_RULES[variant as keyof typeof CRICKET_VARIANT_RULES];
  const keyedTips:Record<string,string> = {
    "Joueurs ou équipes":"Choisis JOUEURS ou ÉQUIPES. Les profils et les bots seront sélectionnés plus loin.",
    "Joueurs / Équipes":"ENGLISH CRICKET se joue à deux joueurs individuels : les équipes ne sont pas disponibles.",
    "Format joueurs":"ENGLISH CRICKET : DUEL obligatoire entre deux joueurs distincts ; MULTI n’est pas disponible.",
    "Sélection des joueurs":"Sélectionne exactement deux profils ou bots pour le batteur et le lanceur.",
    "Format":"En individuel, choisis DUEL ou MULTI. En équipes, définis ton format avant la sélection.",
    "Sélection":"Vérifie les avatars, les profils et les bots IA : chaque participant doit être présent.",
    "Règles de la variante": rule?.description || "Vérifie les règles spécifiques de cette variante.",
    "Scoring": variant==="cut_throat" ? "En CUT-THROAT, les points vont aux adversaires encore ouverts." : variant==="sudden_death" ? "En mort subite, le retard de points peut provoquer une élimination." : variant==="no_score" ? "Sans points, seules les fermetures des objectifs décident du résultat." : "Avec points, une cible fermée rapporte tant qu'un adversaire l'a encore ouverte.",
    "Volées":variant==="quickie" ? "QUICKIE : la partie est limitée à dix volées de trois fléchettes." : "Choisis une limite de volées ou laisse la partie sans limite jusqu’à la victoire.",
    "Départ":"Choisis l'ordre de départ et l'alternance des premiers joueurs, puis vérifie les équipes.",
    "Saisie":"Choisis le clavier ou la cible interactive ; les autres méthodes indisponibles restent grisées.",
    "Départ et saisie":"Vérifie l'ordre de départ et le mode de saisie avant de lancer.",
    "Récapitulatif":"Contrôle le nombre de participants, les cibles et les paramètres avant de jouer.",
    "Choix joueurs":"Choisis exactement deux joueurs : l'un bat, l'autre lance.",
    "Règles et scoring":"ENGLISH : le batteur marque seulement les points au-delà de 40 ; le lanceur retire 1 guichet avec BULL25, 2 avec DBULL50.",
  };
  // Les astuces rapides ne doivent pas annoncer des options propres à Arcade.
  // Chaque variante conserve sa règle spécifique et des conseils applicables en jeu.
  const quickTips = [
    rule?.description || list[0],
    variant === "quickie" ? "QUICKIE : dix volées de trois fléchettes, puis le classement." :
      variant === "pick_it" ? "PICK-IT : les six numéros choisis deviennent les objectifs de la partie." :
      variant === "cut_throat" ? "CUT-THROAT : les points sont ajoutés aux adversaires dont la cible reste ouverte." :
      "Ferme chaque objectif en trois marques : simple = 1, double = 2, triple = 3.",
    "Sur une cible déjà fermée, tu peux marquer tant qu'un adversaire ne l'a pas fermée.",
    "BULL25 compte une marque ; BULL50 en compte deux pour fermer le BULL.",
    "Observe les marques et les scores de chaque camp avant de choisir ta prochaine cible.",
  ];
  const tip=quick?quickTips[index%quickTips.length]:stepName && keyedTips[stepName] ? keyedTips[stepName] : list[Math.min(list.length-1,Math.max(0,step||0))];
  return <div role="note" aria-label="Astuce Awena CRICKET" style={{width:"100%",maxWidth:290,margin:"14px auto",position:"relative",containerType:"inline-size",pointerEvents:"none"}}>
    <img src={awenaConseils} alt="Awena te conseille" style={{display:"block",width:"100%",height:"auto"}}/>
    <div style={{position:"absolute",left:"39%",top:"16%",width:"56%",height:"68%",display:"grid",alignContent:"center",textAlign:"center",padding:"0 1%",boxSizing:"border-box",color:"#271624",overflow:"hidden"}}>
      <strong style={{color:"#dd2034",fontWeight:1000,fontSize:"clamp(8px,4.1cqw,10px)"}}>ASTUCE</strong>
      <span style={{fontSize:"clamp(7px,3.1cqw,9px)",fontWeight:900,lineHeight:1.13,overflowWrap:"break-word"}}>{tip}</span>
    </div>
  </div>;
}
