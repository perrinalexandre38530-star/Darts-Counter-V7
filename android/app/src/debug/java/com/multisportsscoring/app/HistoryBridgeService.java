package com.multisportsscoring.app;

import android.accessibilityservice.AccessibilityService;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.graphics.Rect;
import android.util.Log;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Set;

/** Debug-only, fixed workflow. No gestures, no external network, no system/private DB access. */
public class HistoryBridgeService extends AccessibilityService {
    static final String SOURCE="com.gamelikeapps.dartsAssistant";
    private static volatile HistoryBridgeService instance;
    private static final long LIMIT_MS=180000L;
    private static final int MAX_MATCHES=20, MAX_PAGES=8, MAX_HISTORY_SCROLLS=80;
    private final Handler h=new Handler(Looper.getMainLooper());
    private final LinkedHashMap<String,JSONArray> history=new LinkedHashMap<>();
    private final JSONArray details=new JSONArray();
    private final Set<String> attempted=new HashSet<>();
    private final Set<String> historyScreens=new HashSet<>();
    private boolean running=false,entered=false;
    private String phase="idle",message="Prêt",lastScreen="",diagnostic="Aucune lecture.";
    private long started;
    private int retries=0,pages=0,scrolls=0;
    private JSONArray chosen,detailPages;
    private final Runnable tick=this::step;
    static HistoryBridgeService active(){return instance;}
    @Override protected void onServiceConnected(){super.onServiceConnected();instance=this;}
    @Override public void onAccessibilityEvent(AccessibilityEvent e){/* Poll only during a user-started, bounded session. */}
    @Override public void onInterrupt(){stop("Service interrompu.");}
    @Override public void onDestroy(){stop("Service désactivé.");instance=null;super.onDestroy();}
    void start(JSONArray known){if(running)return;history.clear();while(details.length()>0)details.remove(details.length()-1);attempted.clear();if(known!=null)for(int i=0;i<Math.min(known.length(),10000);i++){JSONArray a=known.optJSONArray(i);if(a!=null&&card(a))attempted.add(a.toString());}historyScreens.clear();running=true;entered=false;phase="history";message="Ouvre Tous les jeux dans Compteur de fléchettes.";started=SystemClock.elapsedRealtime();retries=pages=scrolls=0;chosen=null;detailPages=null;lastScreen="";diagnostic="Session démarrée.";Log.i("MssHistoryBridge",diagnostic);schedule(1500);}
    void stop(String why){if(!running && "Arrêt demandé.".equals(why))return;Log.i("MssHistoryBridge", "Arrêt: "+why+" | "+diagnostic);running=false;h.removeCallbacks(tick);phase="stopped";message=why;chosen=null;detailPages=null;}
    void clear(){stop("Brouillon effacé.");history.clear();while(details.length()>0)details.remove(details.length()-1);attempted.clear();historyScreens.clear();}
    JSONObject snapshot(boolean includeBundle){JSONObject obj=new JSONObject();try{obj.put("running",running);obj.put("message",message);obj.put("count",details.length());obj.put("diagnostic",diagnostic);obj.put("historyCount",history.size());if(!includeBundle)return obj;JSONObject bundle=new JSONObject();bundle.put("schema","mss.history.bridge.v1");bundle.put("package",SOURCE);JSONArray list=new JSONArray();for(JSONArray a:history.values())list.put(a);bundle.put("history",list);bundle.put("details",details);obj.put("bundle",bundle);}catch(Exception ignored){}return obj;}
    private void schedule(long ms){h.removeCallbacks(tick);if(running)h.postDelayed(tick,ms);}
    private static String text(AccessibilityNodeInfo n){return n==null||n.getText()==null?"":n.getText().toString().trim();}
    private static boolean source(AccessibilityNodeInfo n){return n!=null&&SOURCE.contentEquals(n.getPackageName()==null?"":n.getPackageName());}
    private static JSONArray direct(AccessibilityNodeInfo n){JSONArray a=new JSONArray();for(int i=0;i<n.getChildCount();i++){AccessibilityNodeInfo c=n.getChild(i);if(c!=null){if(source(c)&&c.isVisibleToUser()&&!text(c).isEmpty())a.put(text(c));c.recycle();}}return a;}
    private static boolean card(JSONArray a){if(a.length()<17||!a.optString(0).matches("\\d{2}\\.\\d{2}\\.\\d{4} \\d{2}:\\d{2}")||!a.optString(1).equals("FINISHED")||!a.optString(2).matches("X01 \\(\\d+, (Straight Out|Double Out|Master Out), First to \\d+ Sets? \\d+ Legs?\\)")||a.length()!=17)return false;for(int i=3;i<17;i+=7){if(!a.optString(i).equals(i==3?"1.":"2.")||a.optString(i+1).isEmpty()||!a.optString(i+2).equals("Sets:")||!a.optString(i+4).equals("Legs:"))return false;for(int j:new int[]{3,5,6})if(!a.optString(i+j).matches("\\d+"))return false;}return true;}
    private static String signature(JSONArray a){JSONArray k=new JSONArray();for(int i=1;i<a.length();i++)k.put(a.optString(i));return k.toString();}
    private static class Scan {boolean historyTitle=false,statsTitle=false;final JSONArray groups=new JSONArray();final List<AccessibilityNodeInfo> cards=new ArrayList<>();final List<JSONArray> cardGroups=new ArrayList<>();AccessibilityNodeInfo scroll,back;int count=0;void release(){for(AccessibilityNodeInfo n:cards)n.recycle();if(scroll!=null)scroll.recycle();if(back!=null)back.recycle();}}
    private void walk(AccessibilityNodeInfo n,Scan s,int depth){if(!source(n)||!n.isVisibleToUser()||depth>45||++s.count>5000)return;String t=text(n);if(t.equals("Tous les jeux"))s.historyTitle=true;if(t.equals("Statistiques"))s.statsTitle=true;if(n.isClickable()&&s.back==null){for(int i=0;i<n.getChildCount();i++){AccessibilityNodeInfo c=n.getChild(i);if(c!=null){if(source(c)&&"Back".contentEquals(c.getContentDescription()==null?"":c.getContentDescription()))s.back=AccessibilityNodeInfo.obtain(n);c.recycle();if(s.back!=null)break;}}}JSONArray a=direct(n);if(a.length()>0)s.groups.put(a);if(card(a)&&n.isClickable()){s.cards.add(AccessibilityNodeInfo.obtain(n));s.cardGroups.add(a);}if(n.isScrollable()&&s.scroll==null)s.scroll=AccessibilityNodeInfo.obtain(n);for(int i=0;i<n.getChildCount();i++){AccessibilityNodeInfo c=n.getChild(i);if(c!=null){walk(c,s,depth+1);c.recycle();}}}
    // The bottom navigation contains Statistiques on the history screen too.
    static boolean isHistory(boolean historyTitle,boolean statsTitle,boolean hasBack){return historyTitle&&!hasBack;}
    static boolean isDetail(boolean historyTitle,boolean statsTitle,boolean hasBack){return statsTitle&&hasBack&&!historyTitle;}
    private void diagnose(Scan s){String next="Phase="+phase+" ; historique="+isHistory(s.historyTitle,s.statsTitle,s.back!=null)+" ; détail="+isDetail(s.historyTitle,s.statsTitle,s.back!=null)+" ; cartes="+s.cards.size()+" ; groupes="+s.groups.length()+" ; défilement="+(s.scroll!=null)+" ; rapports="+details.length();if(!next.equals(diagnostic)){diagnostic=next;Log.i("MssHistoryBridge",next);}}
    private boolean scroll(Scan s){return s.scroll!=null&&s.scroll.performAction(AccessibilityNodeInfo.ACTION_SCROLL_FORWARD);}
    private void waitAgain(String why){message=why;if(++retries>8)stop(why+" Session arrêtée.");else schedule(900);}
    private void step(){if(!running)return;if(SystemClock.elapsedRealtime()-started>LIMIT_MS){stop("Limite de 3 minutes atteinte. Récupère le lot dans MSS.");return;}
        AccessibilityNodeInfo root=getRootInActiveWindow();if(root==null){waitAgain("Fenêtre temporairement indisponible.");return;}if(!source(root)){root.recycle();if(entered){stop("Application source quittée. Lot conservé en mémoire.");return;}schedule(1000);return;}
        Scan s=new Scan();try{walk(root,s,0);diagnose(s);
            if(phase.equals("history")){
                if(!isHistory(s.historyTitle,s.statsTitle,s.back!=null)){if(!entered){message="En attente de Tous les jeux.";schedule(1000);return;}waitAgain("Historique non reconnu.");return;}entered=true;retries=0;
                if(details.length()>=MAX_MATCHES){stop("Lot pilote de 20 parties atteint. Reviens dans MSS.");return;}
                Set<String> seen=new HashSet<>();for(JSONArray a:s.cardGroups){if(!seen.add(a.toString())){stop("Deux cartes identiques : vérification nécessaire.");return;}history.put(a.toString(),a);}
                for(int i=0;i<s.cards.size();i++){JSONArray a=s.cardGroups.get(i);if(attempted.contains(a.toString()))continue;Rect r=new Rect();s.cards.get(i).getBoundsInScreen(r);if(r.height()<100)continue;chosen=a;detailPages=new JSONArray();pages=0;lastScreen="";if(s.cards.get(i).performAction(AccessibilityNodeInfo.ACTION_CLICK)){attempted.add(a.toString());phase="detail";message="Lecture de "+a.optString(0);Log.i("MssHistoryBridge","Carte ouverte, attente du détail.");schedule(1000);return;}stop("Impossible d’ouvrir une carte reconnue.");return;}
                String screen=s.groups.toString();if(!historyScreens.add(screen)||++scrolls>MAX_HISTORY_SCROLLS||!scroll(s)){stop("Fin du lot visible, ou défilement indisponible. Reviens dans MSS.");return;}schedule(1000);return;
            }
            if(phase.equals("detail")){
                if(!isDetail(s.historyTitle,s.statsTitle,s.back!=null)){waitAgain("Écran statistiques non reconnu.");return;}
                if(pages==0){boolean match=false;for(int i=0;i<s.groups.length();i++){JSONArray a=s.groups.optJSONArray(i);if(a!=null&&card(a)&&signature(a).equals(signature(chosen)))match=true;}if(!match){waitAgain("Le détail ne correspond pas à la carte sélectionnée.");return;}}
                retries=0;String screen=s.groups.toString();if(!screen.equals(lastScreen)){detailPages.put(s.groups);lastScreen=screen;pages++;if(pages<MAX_PAGES&&scroll(s)){schedule(850);return;}}
                JSONObject d=new JSONObject();d.put("card",chosen);d.put("pages",detailPages);details.put(d);chosen=null;detailPages=null;phase="return";message=details.length()+" partie(s) détaillée(s) lue(s).";if(s.back==null||!s.back.performAction(AccessibilityNodeInfo.ACTION_CLICK)){stop("Retour historique impossible.");return;}schedule(1000);return;
            }
            if(phase.equals("return")){if(isHistory(s.historyTitle,s.statsTitle,s.back!=null)){phase="history";historyScreens.clear();retries=0;schedule(250);}else waitAgain("Retour à l’historique non confirmé.");}
        }catch(Exception e){Log.w("MssHistoryBridge","Erreur de lecture: "+e.getClass().getSimpleName());stop("Lecture interrompue : interface non reconnue.");}finally{s.release();root.recycle();}
    }
}
