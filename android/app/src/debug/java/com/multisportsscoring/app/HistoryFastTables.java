package com.multisportsscoring.app;
import org.json.JSONArray;
import java.util.HashSet;
import java.util.Set;
/** Early exit only once all standard report columns have a numeric value for every exact player. */
final class HistoryFastTables {
    private static final String[] REQUIRED={"Legs","Legs Won","Legs Win %","Flèches","Double %","Triple %","Moyenne ∅","Première-9 ∅","Points Max","60+","100+","140+","180","Max Checkout","Min Darts","Checkout %"};
    static boolean complete(JSONArray pages,JSONArray card){
        if(pages==null||card==null)return false;
        int players=(card.length()-3)/7;if(players<2)return false;
        Set<String> required=new HashSet<>(),found=new HashSet<>();
        for(String key:REQUIRED)required.add(key);
        for(int p=0;p<pages.length();p++){JSONArray page=pages.optJSONArray(p);if(page==null)continue;
            for(int i=0;i<page.length();i++){JSONArray g=page.optJSONArray(i);if(g==null||!"Joueurs".equals(g.optString(0)))continue;
                int at=1;while(at<g.length()&&!"1.".equals(g.optString(at)))at++;
                if(at<2||at>=g.length()||g.length()-at!=players*(at+1))continue;
                Set<String> names=new HashSet<>();boolean valid=true;
                for(int r=0;r<players;r++){int n=at+r*(at+1);String name=g.optString(n+1);boolean match=false;
                    for(int j=0;j<players;j++)if(card.optString(4+7*j).equals(name))match=true;
                    if(!match||!names.add(name)||!g.optString(n).matches("\\d+\\.")){valid=false;break;}}
                if(!valid)continue;
                for(int c=1;c<at;c++){String key=g.optString(c);if(!required.contains(key))continue;boolean numeric=true;
                    for(int r=0;r<players;r++){String v=g.optString(at+r*(at+1)+c+1);if(!v.matches("\\d+(?:[,.]\\d+)?%?")||v.endsWith("%")!=key.contains("%")){numeric=false;break;}}
                    if(numeric)found.add(key);
                }
            }
        }
        return found.containsAll(required);
    }
}
