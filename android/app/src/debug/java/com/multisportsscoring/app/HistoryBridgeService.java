package com.multisportsscoring.app;

import android.accessibilityservice.AccessibilityService;
import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.graphics.Rect;
import android.util.AtomicFile;
import android.util.Log;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Set;

/** Debug-only, deterministic, explicitly started, source-package-limited history import. */
public class HistoryBridgeService extends AccessibilityService {
    static final String SOURCE="com.gamelikeapps.dartsAssistant";
    private static volatile HistoryBridgeService instance;
    static final String REVISION="H6";
    static final int MAX_MATCHES=100, MAX_SUMMARIES=2000, MAX_BYTES=12_000_000;
    private static final long LIMIT_MS=900000L;
    private static final int MAX_PAGES=12, MAX_HISTORY_SCROLLS=2500, MAX_WAIT=6;
    private final Handler h=new Handler(Looper.getMainLooper());
    private final LinkedHashMap<String,JSONArray> history=new LinkedHashMap<>();
    private final JSONArray details=new JSONArray(), failures=new JSONArray();
    private final Set<String> attempted=new HashSet<>(), historyScreens=new HashSet<>();
    private final LinkedHashMap<String,Integer> failedAttempts=new LinkedHashMap<>();
    private boolean running=false,entered=false,quick=false,scrollPending=false,pending=false;
    private String scope="",phase="idle",message="Prêt",lastScreen="",diagnostic="Aucune lecture.";
    private long started, actionAt;
    private int retries=0,pages=0,scrolls=0,headerBacks=0,stalledScrolls=0;
    private JSONArray chosen,detailPages;
    private final Runnable tick=this::step;
    static HistoryBridgeService active(){return instance;}
    @Override protected void onServiceConnected(){super.onServiceConnected();instance=this;}
    @Override public void onAccessibilityEvent(AccessibilityEvent e){/* Only the bounded polling loop reads nodes. */}
    @Override public void onInterrupt(){stop("Service interrompu.");}
    @Override public void onDestroy(){stop("Service désactivé.");instance=null;super.onDestroy();}
    static boolean validScope(String s){return s!=null&&!s.isEmpty()&&s.length()<=512;}
    private static AtomicFile file(Context c,String scope)throws Exception{
        if(!validScope(scope))throw new IllegalArgumentException("scope");
        byte[] digest=MessageDigest.getInstance("SHA-256").digest(scope.getBytes(StandardCharsets.UTF_8));
        StringBuilder id=new StringBuilder();for(byte b:digest)id.append(String.format(java.util.Locale.ROOT,"%02x",b&255));
        return new AtomicFile(new File(c.getFilesDir(),"mss-history-h2-"+id+".json"));
    }
    static JSONObject readCheckpoint(Context c,String scope)throws Exception{
        AtomicFile f=file(c,scope);
        try{return new JSONObject(new String(f.readFully(),StandardCharsets.UTF_8));}
        catch(java.io.FileNotFoundException e){return null;}
    }
    static void deleteCheckpoint(Context c,String scope)throws Exception{file(c,scope).delete();}
    private JSONObject bundle()throws Exception{
        JSONObject b=new JSONObject();b.put("schema","mss.history.bridge.v1");b.put("package",SOURCE);JSONArray list=new JSONArray();for(JSONArray a:history.values())list.put(a);b.put("history",list);b.put("details",details);return b;
    }
    private void checkpoint()throws Exception{
        JSONObject obj=new JSONObject();obj.put("bundle",bundle());obj.put("failures",failures);obj.put("message",message);obj.put("diagnostic",diagnostic);
        byte[] raw=obj.toString().getBytes(StandardCharsets.UTF_8);if(raw.length>MAX_BYTES)throw new IllegalStateException("checkpoint too large");
        AtomicFile f=file(this,scope);FileOutputStream stream=f.startWrite();try{stream.write(raw);f.finishWrite(stream);pending=true;}catch(Exception e){f.failWrite(stream);throw e;}
    }
    private void reset(){history.clear();while(details.length()>0)details.remove(details.length()-1);while(failures.length()>0)failures.remove(failures.length()-1);attempted.clear();historyScreens.clear();failedAttempts.clear();chosen=null;detailPages=null;}
    boolean isRunning(){return running;}
    boolean owns(String s){return scope.equals(s);}
    void start(String owner,JSONArray known,boolean fast)throws Exception{
        if(running)throw new IllegalStateException("Session déjà active.");
        if(readCheckpoint(this,owner)!=null)throw new IllegalStateException("Charge et enregistre le brouillon précédent avant de démarrer.");
        reset();scope=owner;quick=fast;
        if(known!=null)for(int i=0;i<Math.min(known.length(),15000);i++){JSONArray a=known.optJSONArray(i);if(a!=null&&card(a))attempted.add(a.toString());}
        running=true;entered=false;phase="history";message="Ouvre Tous les jeux dans Compteur de fléchettes.";started=SystemClock.elapsedRealtime();retries=pages=scrolls=headerBacks=stalledScrolls=0;lastScreen="";scrollPending=false;diagnostic="Session "+REVISION+" démarrée.";Log.i("MssHistoryBridge",diagnostic);
        try{checkpoint();}catch(Exception e){running=false;throw e;}schedule(850);
    }
    void stop(String why){if(!running)return;running=false;h.removeCallbacks(tick);phase="stopped";message=why;chosen=null;detailPages=null;Log.i("MssHistoryBridge","Arrêt: "+why+" | "+diagnostic);try{checkpoint();}catch(Exception e){message+=" Dernière sauvegarde non actualisée.";Log.w("MssHistoryBridge","Checkpoint non actualisé.");}}
    void clear(String owner)throws Exception{if(running)throw new IllegalStateException("Arrête la session d’abord.");deleteCheckpoint(this,owner);if(owns(owner)){reset();pending=false;phase="idle";message="Brouillon effacé.";diagnostic="Aucune lecture.";}}
    static JSONObject snapshot(Context context,String owner,boolean includeBundle)throws Exception{
        HistoryBridgeService s=active();if(s!=null&&s.owns(owner))return s.currentSnapshot(includeBundle);
        JSONObject saved=readCheckpoint(context,owner);JSONObject out=new JSONObject();out.put("running",false);out.put("otherSession",s!=null&&s.running);out.put("pending",saved!=null);
        if(saved==null)return out;
        JSONObject b=saved.getJSONObject("bundle");JSONArray f=saved.optJSONArray("failures");out.put("count",b.getJSONArray("details").length());out.put("historyCount",b.getJSONArray("history").length());out.put("failureCount",f==null?0:f.length());out.put("message","Brouillon conservé. "+saved.optString("message"));out.put("diagnostic",saved.optString("diagnostic"));if(includeBundle){out.put("bundle",b);out.put("failures",f==null?new JSONArray():f);}return out;
    }
    private JSONObject currentSnapshot(boolean includeBundle)throws Exception{JSONObject obj=new JSONObject();obj.put("running",running);obj.put("message",message);obj.put("count",details.length());obj.put("diagnostic",diagnostic);obj.put("historyCount",history.size());obj.put("failureCount",failures.length());obj.put("pending",pending);if(includeBundle&&pending){obj.put("bundle",bundle());obj.put("failures",failures);}return obj;}
    private void schedule(long ms){h.removeCallbacks(tick);if(running)h.postDelayed(tick,ms);}
    private static String text(AccessibilityNodeInfo n){return n==null||n.getText()==null?"":n.getText().toString().trim();}
    private static boolean source(AccessibilityNodeInfo n){return n!=null&&SOURCE.contentEquals(n.getPackageName()==null?"":n.getPackageName());}
    private static JSONArray direct(AccessibilityNodeInfo n){JSONArray a=new JSONArray();for(int i=0;i<n.getChildCount();i++){AccessibilityNodeInfo c=n.getChild(i);if(c!=null){if(source(c)&&c.isVisibleToUser()&&!text(c).isEmpty())a.put(text(c));c.recycle();}}return a;}
    static boolean card(JSONArray a){if(a==null||a.length()!=17||!a.optString(0).matches("\\d{2}\\.\\d{2}\\.\\d{4} \\d{2}:\\d{2}")||!a.optString(1).equals("FINISHED")||!a.optString(2).matches("X01 \\(\\d+, (Straight Out|Double Out|Master Out), First to \\d+ Sets? \\d+ Legs?\\)"))return false;for(int i=3;i<17;i+=7){if(!a.optString(i).equals(i==3?"1.":"2.")||a.optString(i+1).isEmpty()||!a.optString(i+2).equals("Sets:")||!a.optString(i+4).equals("Legs:"))return false;for(int j:new int[]{3,5,6})if(!a.optString(i+j).matches("\\d+"))return false;}return true;}
    static String signature(JSONArray a){JSONArray k=new JSONArray();for(int i=1;i<a.length();i++)k.put(a.optString(i));return k.toString();}
    private static class Scan {boolean historyTitle=false,statsTitle=false;final JSONArray groups=new JSONArray();final List<AccessibilityNodeInfo> cards=new ArrayList<>();final List<JSONArray> cardGroups=new ArrayList<>();AccessibilityNodeInfo scroll,back;int count=0;void release(){for(AccessibilityNodeInfo n:cards)n.recycle();if(scroll!=null)scroll.recycle();if(back!=null)back.recycle();}}
    private void walk(AccessibilityNodeInfo n,Scan s,int depth){if(!source(n)||!n.isVisibleToUser()||depth>45||++s.count>5000)return;String t=text(n);if(t.equals("Tous les jeux"))s.historyTitle=true;if(t.equals("Statistiques"))s.statsTitle=true;if(n.isClickable()&&s.back==null){for(int i=0;i<n.getChildCount();i++){AccessibilityNodeInfo c=n.getChild(i);if(c!=null){if(source(c)&&"Back".contentEquals(c.getContentDescription()==null?"":c.getContentDescription()))s.back=AccessibilityNodeInfo.obtain(n);c.recycle();if(s.back!=null)break;}}}JSONArray a=direct(n);if(a.length()>0)s.groups.put(a);if(card(a)&&n.isClickable()){s.cards.add(AccessibilityNodeInfo.obtain(n));s.cardGroups.add(a);}if(n.isScrollable()&&s.scroll==null)s.scroll=AccessibilityNodeInfo.obtain(n);for(int i=0;i<n.getChildCount();i++){AccessibilityNodeInfo c=n.getChild(i);if(c!=null){walk(c,s,depth+1);c.recycle();}}}
    static boolean isHistory(boolean historyTitle,boolean statsTitle,boolean hasBack){return historyTitle&&!hasBack;}
    static boolean isDetail(boolean historyTitle,boolean statsTitle,boolean hasBack){return statsTitle&&hasBack&&!historyTitle;}
    private void diagnose(Scan s){String next="H6 phase="+phase+" ; historique="+isHistory(s.historyTitle,s.statsTitle,s.back!=null)+" ; détail="+isDetail(s.historyTitle,s.statsTitle,s.back!=null)+" ; cartes="+s.cards.size()+" ; groupes="+s.groups.length()+" ; résumés="+history.size()+" ; connus="+attempted.size()+" ; rapports="+details.length()+" ; anomalies="+failures.length();if(!next.equals(diagnostic)){diagnostic=next;Log.i("MssHistoryBridge",next);}}
    private boolean scroll(Scan s,int action){return s.scroll!=null&&s.scroll.performAction(action);}
    private void waitAgain(String why){message=why;if(++retries>MAX_WAIT)stop(why+" Session arrêtée.");else schedule(650);}
    /** On a recognized detail page, use only its actual Back control, never a global click. */
    private void returnHistory(Scan s){chosen=null;detailPages=null;phase="return";retries=0;scrollPending=false;if(s.back==null||!s.back.performAction(AccessibilityNodeInfo.ACTION_CLICK)){stop("Retour historique impossible ; brouillon conservé.");return;}schedule(550);}
    private void rejectChosen(String reason,Scan s)throws Exception{
        if(chosen==null){stop("Carte perdue ; brouillon conservé.");return;}
        String key=chosen.toString();int tries=failedAttempts.containsKey(key)?failedAttempts.get(key)+1:1;failedAttempts.put(key,tries);
        if(tries>=2){attempted.add(key);JSONObject f=new JSONObject();f.put("date",chosen.optString(0));f.put("reason",reason);failures.put(f);message="Une rencontre ignorée ; poursuite du lot.";checkpoint();Log.i("MssHistoryBridge","Carte ignorée après deux tentatives: "+reason);}else{message="Nouvelle tentative prévue.";Log.i("MssHistoryBridge","Nouvelle tentative: "+reason);}
        if(isDetail(s.historyTitle,s.statsTitle,s.back!=null)){returnHistory(s);return;}
        if(isHistory(s.historyTitle,s.statsTitle,s.back!=null)){chosen=null;detailPages=null;phase="history";retries=0;schedule(250);return;}
        stop("Écran inattendu ; retour manuel nécessaire. Brouillon conservé.");
    }
    private void finishDetail(Scan s)throws Exception{
        JSONObject d=new JSONObject();d.put("card",chosen);d.put("pages",detailPages);details.put(d);attempted.add(chosen.toString());message=details.length()+" rapport(s) lu(s).";checkpoint();returnHistory(s);
    }
    private void step(){if(!running)return;if(SystemClock.elapsedRealtime()-started>LIMIT_MS){stop("Limite de 15 minutes atteinte. Charge le lot dans MSS.");return;}
        AccessibilityNodeInfo root=getRootInActiveWindow();if(root==null){waitAgain("Fenêtre temporairement indisponible.");return;}if(!source(root)){root.recycle();if(entered){stop("Application source quittée. Brouillon conservé.");return;}schedule(750);return;}
        Scan s=new Scan();try{walk(root,s,0);diagnose(s);
            if(phase.equals("history")){
                if(!isHistory(s.historyTitle,s.statsTitle,s.back!=null)){if(!entered){message="En attente de Tous les jeux.";schedule(750);return;}waitAgain("Historique non reconnu.");return;}entered=true;retries=0;
                if(details.length()>=MAX_MATCHES||history.size()>=MAX_SUMMARIES){stop("Limite du lot H2 atteinte. Charge et enregistre le lot.");return;}
                Set<String> seen=new HashSet<>();boolean changed=false;
                for(JSONArray a:s.cardGroups){String key=a.toString();if(!seen.add(key)){JSONObject f=new JSONObject();f.put("date",a.optString(0));f.put("reason","Deux cartes identiques : indiscernables");failures.put(f);history.remove(key);stop("Deux cartes identiques : vérification nécessaire.");return;}if(history.size()<MAX_SUMMARIES&&!history.containsKey(key)&&!attempted.contains(key)){history.put(key,a);changed=true;}}
                if(changed)checkpoint();
                if(history.size()>=MAX_SUMMARIES){stop("Limite de 2 000 résumés atteinte.");return;}
                if(!quick)for(int i=0;i<s.cards.size();i++){JSONArray a=s.cardGroups.get(i);if(attempted.contains(a.toString()))continue;Rect r=new Rect();s.cards.get(i).getBoundsInScreen(r);if(r.height()<100)continue;chosen=a;detailPages=new JSONArray();pages=0;headerBacks=0;lastScreen="";scrollPending=false;retries=0;if(s.cards.get(i).performAction(AccessibilityNodeInfo.ACTION_CLICK)){phase="detail";message="Lecture du détail.";Log.i("MssHistoryBridge","Carte ouverte, attente du détail.");schedule(650);return;}rejectChosen("Ouverture de carte refusée.",s);return;}
                String screen=s.groups.toString();
                if(scrollPending&&screen.equals(lastScreen)&&SystemClock.elapsedRealtime()-actionAt<1800){schedule(300);return;}
                if(!historyScreens.add(screen)){if(++stalledScrolls>=3){stop("Défilement sans progression. Charge le lot dans MSS.");return;}}else stalledScrolls=0;
                if(++scrolls>MAX_HISTORY_SCROLLS){stop("Limite de parcours atteinte. Charge le lot dans MSS.");return;}
                if(!scroll(s,AccessibilityNodeInfo.ACTION_SCROLL_FORWARD)){if(++stalledScrolls>=3){stop("Fin du parcours visible ou défilement indisponible. Charge le lot dans MSS.");return;}schedule(650);return;}
                lastScreen=screen;scrollPending=true;actionAt=SystemClock.elapsedRealtime();schedule(650);return;
            }
            if(phase.equals("detail")){
                if(!isDetail(s.historyTitle,s.statsTitle,s.back!=null)){if(++retries>MAX_WAIT)rejectChosen("Écran statistiques non reconnu.",s);else schedule(600);return;}
                if(pages==0){boolean match=false,hasHeader=false;for(int i=0;i<s.groups.length();i++){JSONArray a=s.groups.optJSONArray(i);if(card(a)){hasHeader=true;if(signature(a).equals(signature(chosen)))match=true;}}
                    if(!match){if(!hasHeader&&headerBacks<3&&scroll(s,AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD)){headerBacks++;schedule(650);return;}if(++retries>4)rejectChosen("Le détail ne correspond pas à la carte sélectionnée.",s);else schedule(600);return;}}
                String screen=s.groups.toString();
                if(scrollPending&&screen.equals(lastScreen)&&SystemClock.elapsedRealtime()-actionAt<1800){schedule(300);return;}
                retries=0;if(!screen.equals(lastScreen)){detailPages.put(s.groups);lastScreen=screen;pages++;if(pages<MAX_PAGES&&scroll(s,AccessibilityNodeInfo.ACTION_SCROLL_FORWARD)){scrollPending=true;actionAt=SystemClock.elapsedRealtime();schedule(600);return;}}
                finishDetail(s);return;
            }
            if(phase.equals("return")){if(isHistory(s.historyTitle,s.statsTitle,s.back!=null)){phase="history";historyScreens.clear();scrollPending=false;retries=stalledScrolls=0;schedule(120);}else waitAgain("Retour à l’historique non confirmé.");}
        }catch(Exception e){Log.w("MssHistoryBridge","Erreur H2: "+e.getClass().getSimpleName());stop("Lecture interrompue ; dernier brouillon conservé si sauvegardé.");}finally{s.release();root.recycle();}
    }
}
