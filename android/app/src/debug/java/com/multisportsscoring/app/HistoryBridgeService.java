package com.multisportsscoring.app;

import android.accessibilityservice.AccessibilityService;
import android.content.Context;
import android.content.Intent;
import android.widget.Toast;
import android.os.Handler;
import android.os.Build;
import android.os.Bundle;
import android.os.Looper;
import android.os.SystemClock;
import android.graphics.Rect;
import android.util.AtomicFile;
import android.util.Log;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityWindowInfo;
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
import java.util.Map;
import java.util.Locale;
import java.util.Set;

/** Debug-only, deterministic, explicitly started, source-package-limited history import. */
public class HistoryBridgeService extends AccessibilityService {
    static final String SOURCE="com.gamelikeapps.dartsAssistant";
    private static volatile HistoryBridgeService instance;
    static final String REVISION="H8"; // Checkpoint / JS protocol retained.
    static final String PATCH="H19";
    private static final int SOFT_CHECKPOINT_BYTES=8_000_000, MAX_DETAIL_BYTES=250_000, MAX_REWIND_STEPS=2500;
    static final int MAX_MATCHES=100, MAX_SUMMARIES=2000, MAX_BYTES=12_000_000;
    private static final long LIMIT_MS=900000L, START_WAIT_MS=30000L;
    private static final int MAX_PAGES=32, MAX_HISTORY_SCROLLS=2500, MAX_WAIT=6;
    private final Handler h=new Handler(Looper.getMainLooper());
    private final LinkedHashMap<String,JSONArray> history=new LinkedHashMap<>();
    private final JSONArray details=new JSONArray(), failures=new JSONArray();
    private final Set<String> attempted=new HashSet<>(), historyScreens=new HashSet<>();
    private final LinkedHashMap<String,Integer> failedAttempts=new LinkedHashMap<>();
    private boolean running=false,entered=false,quick=false,scrollPending=false,pending=false,resumable=false;
    private boolean returnWhenFinished=false, lastCheckpointOk=false;
    private final Set<String> targets=new HashSet<>();
    private int summaryLimit=0,knownSkipped=0;
    private final Set<String> skipped=new HashSet<>(), rejected=new HashSet<>();
    private boolean resumeNavigation=false, needsRewind=false, rewindPending=false, historyTabTried=false;
    private int rewindSteps=0, rewindStalls=0, checkpointBytes=0, detailBytes=0;
    private String rewindScreen="",sessionToken="";
    private long rewindAt=0;
    private String scope="",phase="idle",message="Prêt",lastScreen="",diagnostic="Aucune lecture.";
    private long started, actionAt, scanSpentMs=0;
    private int scanRuns=0;
    private boolean scanTimingComplete=true;
    private int retries=0,pages=0,scrolls=0,headerBacks=0,stalledScrolls=0;
    private JSONArray chosen,detailPages;
    private boolean collectSectors=false,sectorSection=false;
    private final Set<Integer> sectorDone=new HashSet<>(),sectorPageAttempts=new HashSet<>();
    private JSONArray sectorResults=new JSONArray();
    private HistorySectorReader sectorReader;
    private String sectorPage="";
    private int sectorReadCount=0;
    private final Runnable tick=this::step;
    static HistoryBridgeService active(){return instance;}
    @Override protected void onServiceConnected(){super.onServiceConnected();instance=this;}
    @Override public void onAccessibilityEvent(AccessibilityEvent e){/* Only the bounded polling loop reads nodes. */}
    @Override public void onInterrupt(){pause("Service interrompu.");}
    @Override public void onDestroy(){pause("Service désactivé.");instance=null;super.onDestroy();}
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
    /** Monotonic active duration: no idle time between paused attempts. The
     * saved checkpoint is a lower bound after process death or an old driver. */
    private long activeScanMs(){return scanSpentMs+(running?Math.max(0,SystemClock.elapsedRealtime()-started):0);}
    private void putMetrics(JSONObject obj)throws Exception{
        obj.put("scanActiveMs",activeScanMs());obj.put("scanRuns",scanRuns);obj.put("scanTimingComplete",scanTimingComplete);obj.put("scanMode",quick?"express":collectSectors?"impacts":"stats");obj.put("scanLimit",summaryLimit);obj.put("knownSkipped",knownSkipped);obj.put("scanScrolls",scrolls);obj.put("rewindSteps",rewindSteps);
    }
    private void checkpoint()throws Exception{
        JSONObject obj=new JSONObject();obj.put("bundle",bundle());obj.put("sessionToken",sessionToken);obj.put("failures",failures);obj.put("resumable",running||resumable);obj.put("quick",quick);obj.put("sectors",collectSectors);obj.put("limit",summaryLimit);obj.put("boundedDetails",true);JSONArray selected=new JSONArray();for(String key:targets)selected.put(new JSONArray(key));obj.put("targets",selected);JSONArray rejectedCards=new JSONArray();for(String key:rejected)rejectedCards.put(new JSONArray(key));obj.put("rejectedCards",rejectedCards);obj.put("sectorCount",sectorReadCount);obj.put("message",message);obj.put("diagnostic",diagnostic);putMetrics(obj);obj.put("runningAtCheckpoint",running);
        byte[] raw=obj.toString().getBytes(StandardCharsets.UTF_8);if(raw.length>MAX_BYTES)throw new IllegalStateException("checkpoint too large");
        AtomicFile f=file(this,scope);FileOutputStream stream=f.startWrite();try{stream.write(raw);f.finishWrite(stream);pending=true;checkpointBytes=raw.length;}catch(Exception e){f.failWrite(stream);throw e;}
    }
    private void reset(){clearSectorState();sectorReadCount=0;history.clear();while(details.length()>0)details.remove(details.length()-1);while(failures.length()>0)failures.remove(failures.length()-1);attempted.clear();targets.clear();skipped.clear();rejected.clear();resumeNavigation=false;knownSkipped=0;historyScreens.clear();failedAttempts.clear();chosen=null;detailPages=null;}
    boolean isRunning(){return running;}
    boolean owns(String s){return scope.equals(s);}
    void start(String owner,JSONArray known,boolean fast,boolean sectors,JSONArray selected,int limit,boolean resume,boolean autoReturn)throws Exception{
        if(running)throw new IllegalStateException("Session déjà active.");
        JSONObject previous=readCheckpoint(this,owner);
        if(previous!=null&&(!resume||!previous.optBoolean("resumable")))throw new IllegalStateException("Charge et enregistre le brouillon précédent avant de démarrer.");
        if(resume&&previous==null)throw new IllegalStateException("Pas de session à reprendre.");
        reset();returnWhenFinished=autoReturn;lastCheckpointOk=false;sessionToken=java.util.UUID.randomUUID().toString();needsRewind=true;rewindPending=false;rewindSteps=rewindStalls=checkpointBytes=0;rewindScreen="";scope=owner;quick=fast;collectSectors=!fast&&sectors&&Build.VERSION.SDK_INT>=34;resumable=false;
        summaryLimit=limit==1||limit==10||limit==25?limit:0;
        scanSpentMs=0;scanRuns=1;scanTimingComplete=true;
        if(previous!=null){
            scanSpentMs=Math.max(0,previous.optLong("scanActiveMs",0));scanRuns=Math.max(0,previous.optInt("scanRuns",0))+1;
            scanTimingComplete=previous.has("scanActiveMs")&&previous.optBoolean("scanTimingComplete",false)&&!previous.optBoolean("runningAtCheckpoint",true);
        }
        if(previous!=null){quick=previous.optBoolean("quick");collectSectors=previous.optBoolean("sectors")&&Build.VERSION.SDK_INT>=34;summaryLimit=quick||previous.optBoolean("boundedDetails",false)?previous.optInt("limit"):0;selected=previous.optJSONArray("targets");}
        if(selected!=null){if(selected.length()>100)throw new IllegalArgumentException("100 parties maximum.");for(int i=0;i<selected.length();i++){JSONArray a=selected.optJSONArray(i);if(!card(a))throw new IllegalArgumentException("Carte invalide.");targets.add(a.toString());}}
        if(!targets.isEmpty()){quick=false;summaryLimit=0;}
        if(known!=null&&targets.isEmpty())for(int i=0;i<Math.min(known.length(),15000);i++){JSONArray a=known.optJSONArray(i);if(a!=null&&card(a))attempted.add(a.toString());}
        if(previous!=null){
            JSONObject b=previous.getJSONObject("bundle");JSONArray list=b.getJSONArray("history"),reports=b.getJSONArray("details"),errors=previous.optJSONArray("failures");
            // Validated summaries from this interrupted detailed scan must not suppress unfinished reports.
            for(int i=0;i<list.length();i++){JSONArray a=list.getJSONArray(i);history.put(a.toString(),a);if(quick)attempted.add(a.toString());else attempted.remove(a.toString());}
            for(int i=0;i<reports.length();i++){JSONObject d=reports.getJSONObject(i);details.put(d);attempted.add(d.getJSONArray("card").toString());}
            if(errors!=null)for(int i=0;i<errors.length();i++)failures.put(errors.get(i));
            JSONArray rejectedCards=previous.optJSONArray("rejectedCards");
            if(rejectedCards!=null)for(int i=0;i<Math.min(rejectedCards.length(),MAX_SUMMARIES);i++){JSONArray a=rejectedCards.optJSONArray(i);if(card(a)){rejected.add(a.toString());attempted.add(a.toString());}}
            sectorReadCount=previous.optInt("sectorCount");
        }
        running=true;entered=false;resumeNavigation=true;historyTabTried=false;phase="history";message="Ouvre Tous les jeux dans Compteur de fléchettes.";started=SystemClock.elapsedRealtime();retries=pages=scrolls=headerBacks=stalledScrolls=0;lastScreen="";scrollPending=false;diagnostic="Session "+REVISION+" / "+PATCH+" démarrée.";Log.i("MssHistoryBridge",diagnostic);
        try{checkpoint();}catch(Exception e){running=false;throw e;}schedule(400);
    }
    void pause(String why){if(running){resumable=true;stop(why);}}
    void stop(String why){if(!running)return;scanSpentMs=activeScanMs();running=false;h.removeCallbacks(tick);if(sectorReader!=null){sectorReader.cancel();sectorReader=null;}if(!resumable&&phase.equals("detail")&&chosen!=null&&detailPages!=null&&pages>0&&details.length()<MAX_MATCHES&&!attempted.contains(chosen.toString()))try{appendCurrentDetail();why+=" Rapport en cours conservé partiellement.";}catch(Exception ignored){}phase="stopped";message=why;chosen=null;detailPages=null;Log.i("MssHistoryBridge","Arrêt: "+why+" | "+diagnostic);lastCheckpointOk=false;try{checkpoint();lastCheckpointOk=true;}catch(Exception e){message+=" Dernière sauvegarde non actualisée.";Log.w("MssHistoryBridge","Checkpoint non actualisé.");}}
    /** One-shot return only after a fully written terminal checkpoint, with the original source still visible.
     * No background relaunch on pause, interruption, source departure or old UI clients. */
    private void finishAndReturn(String why){
        stop(why);
        if(!lastCheckpointOk||resumable)return;
        boolean goBack=returnWhenFinished;
        returnWhenFinished=false;
        AccessibilityNodeInfo activeRoot=null;
        try{
            activeRoot=getRootInActiveWindow();
            if(!source(activeRoot))return;
            // Also informs the user when Android silently blocks the activity launch.
            Toast.makeText(this,"Lecture terminée. Vérifie le lot dans MSS.",Toast.LENGTH_SHORT).show();
            if(!goBack)return;
            Intent launch=getPackageManager().getLaunchIntentForPackage(getPackageName());
            if(launch!=null){launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_SINGLE_TOP);startActivity(launch);}
        }catch(RuntimeException e){Log.w("MssHistoryBridge","Retour automatique indisponible.");}
        finally{if(activeRoot!=null)activeRoot.recycle();}
    }
    private void pauseStartup(String why){
        pause(why);
        // No automatic foreground switch for a paused scan.
        AccessibilityNodeInfo activeRoot=null;
        try{activeRoot=getRootInActiveWindow();if(source(activeRoot))Toast.makeText(this,"Scan en pause. Reviens dans MSS pour reprendre.",Toast.LENGTH_LONG).show();}
        catch(RuntimeException e){Log.w("MssHistoryBridge","Notification de pause indisponible.");}
        finally{if(activeRoot!=null)activeRoot.recycle();}
    }
    void clear(String owner)throws Exception{if(running)throw new IllegalStateException("Arrête la session d’abord.");deleteCheckpoint(this,owner);if(owns(owner)){reset();pending=false;resumable=false;phase="idle";message="Brouillon effacé.";diagnostic="Aucune lecture.";}}
    static JSONObject snapshot(Context context,String owner,boolean includeBundle)throws Exception{
        HistoryBridgeService s=active();if(s!=null&&s.owns(owner))return s.currentSnapshot(includeBundle);
        JSONObject saved=readCheckpoint(context,owner);JSONObject out=new JSONObject();out.put("running",false);out.put("otherSession",s!=null&&s.running);out.put("pending",saved!=null);out.put("resumable",saved!=null&&saved.optBoolean("resumable"));
        if(saved==null)return out;out.put("sessionToken",saved.optString("sessionToken"));
        for(String key:new String[]{"scanActiveMs","scanRuns","scanTimingComplete","scanMode","scanLimit","knownSkipped","scanScrolls","rewindSteps"})if(saved.has(key))out.put(key,saved.get(key));
        if(saved.optBoolean("runningAtCheckpoint",false))out.put("scanTimingComplete",false);
        JSONObject b=saved.getJSONObject("bundle");JSONArray f=saved.optJSONArray("failures");out.put("count",b.getJSONArray("details").length());out.put("historyCount",b.getJSONArray("history").length());out.put("sectorCount",saved.optInt("sectorCount",0));out.put("failureCount",f==null?0:f.length());JSONArray selected=saved.optJSONArray("targets");out.put("targetCount",selected==null?0:selected.length());out.put("targetRemaining",missingTargets(selected,b.getJSONArray("details")));out.put("message","Brouillon conservé. "+saved.optString("message"));out.put("diagnostic",saved.optString("diagnostic"));if(includeBundle){out.put("bundle",b);out.put("failures",f==null?new JSONArray():f);}return out;
    }
    private static int missingTargets(JSONArray selected,JSONArray reports){
        if(selected==null)return 0;Set<String> found=new HashSet<>();
        for(int i=0;i<reports.length();i++){JSONObject report=reports.optJSONObject(i);JSONArray c=report==null?null:report.optJSONArray("card");if(c!=null)found.add(c.toString());}
        int missing=0;for(int i=0;i<selected.length();i++){JSONArray c=selected.optJSONArray(i);if(c!=null&&!found.contains(c.toString()))missing++;}return missing;
    }
    private JSONArray selectedCards()throws Exception{JSONArray selected=new JSONArray();for(String key:targets)selected.put(new JSONArray(key));return selected;}
    private JSONObject currentSnapshot(boolean includeBundle)throws Exception{JSONObject obj=new JSONObject();obj.put("running",running);obj.put("sessionToken",sessionToken);obj.put("message",message);obj.put("count",details.length());obj.put("diagnostic",diagnostic);obj.put("historyCount",history.size());obj.put("sectorCount",sectorReadCount);obj.put("failureCount",failures.length());obj.put("pending",pending);obj.put("resumable",resumable);obj.put("knownSkipped",knownSkipped);obj.put("targetCount",targets.size());obj.put("targetRemaining",missingTargets(selectedCards(),details));if(pending||running)putMetrics(obj);if(includeBundle&&pending){obj.put("bundle",bundle());obj.put("sessionToken",sessionToken);obj.put("failures",failures);obj.put("resumable",running||resumable);obj.put("quick",quick);obj.put("sectors",collectSectors);obj.put("limit",summaryLimit);JSONArray selected=new JSONArray();for(String key:targets)selected.put(new JSONArray(key));obj.put("targets",selected);}return obj;}
    private void schedule(long ms){h.removeCallbacks(tick);if(running)h.postDelayed(tick,ms);}
    private static String text(AccessibilityNodeInfo n){return n==null||n.getText()==null?"":n.getText().toString().trim();}
    private static boolean source(AccessibilityNodeInfo n){return n!=null&&SOURCE.contentEquals(n.getPackageName()==null?"":n.getPackageName());}
    private static JSONArray direct(AccessibilityNodeInfo n){JSONArray a=new JSONArray();for(int i=0;i<n.getChildCount();i++){AccessibilityNodeInfo c=n.getChild(i);if(c!=null){if(source(c)&&c.isVisibleToUser()&&!text(c).isEmpty())a.put(text(c));c.recycle();}}return a;}
    private static boolean allDirectTextVisible(AccessibilityNodeInfo n){for(int i=0;i<n.getChildCount();i++){AccessibilityNodeInfo c=n.getChild(i);if(c!=null){try{if(source(c)&&!text(c).isEmpty()&&!c.isVisibleToUser())return false;}finally{c.recycle();}}}return true;}
    static boolean card(JSONArray a){if(a==null||a.length()<17||a.length()>73||(a.length()-3)%7!=0||!a.optString(0).matches("\\d{2}\\.\\d{2}\\.\\d{4} \\d{2}:\\d{2}")||!a.optString(1).equals("FINISHED")||!a.optString(2).matches("X01 \\(\\d+, (Straight Out|Double Out|Master Out), First to \\d+ Sets? \\d+ Legs?\\)"))return false;Set<String> names=new HashSet<>();for(int i=3;i<a.length();i+=7){if(!a.optString(i).equals(((i-3)/7+1)+".")||a.optString(i+1).isEmpty()||a.optString(i+1).length()>120||!names.add(a.optString(i+1).toLowerCase(Locale.ROOT))||!a.optString(i+2).equals("Sets:")||!a.optString(i+4).equals("Legs:"))return false;for(int j:new int[]{3,5,6})if(!a.optString(i+j).matches("\\d+"))return false;}return true;}
    static String signature(JSONArray a){JSONArray k=new JSONArray();for(int i=1;i<a.length();i++)k.put(a.optString(i));return k.toString();}
    private static class Label {final String text;final Rect bounds;Label(String t,Rect b){text=t;bounds=new Rect(b);}}
    private static class Scan {boolean historyTitle=false,statsTitle=false;final List<Label> labels=new ArrayList<>();final JSONArray groups=new JSONArray();final List<AccessibilityNodeInfo> cards=new ArrayList<>();final List<JSONArray> cardGroups=new ArrayList<>();final Rect window=new Rect();AccessibilityNodeInfo scroll,back,historyTab;boolean ambiguousTab=false;int count=0;void release(){for(AccessibilityNodeInfo n:cards)n.recycle();if(scroll!=null)scroll.recycle();if(back!=null)back.recycle();if(historyTab!=null)historyTab.recycle();}}
    private void walk(AccessibilityNodeInfo n,Scan s,int depth){if(!source(n)||!n.isVisibleToUser()||depth>45||++s.count>5000)return;if(depth==0)n.getBoundsInScreen(s.window);String t=text(n);Rect titleBounds=new Rect();n.getBoundsInScreen(titleBounds);
        boolean header=s.window.isEmpty()||(!titleBounds.isEmpty()&&titleBounds.centerY()<s.window.top+s.window.height()*0.32);
        if(t.equals("Tous les jeux")){if(header)s.historyTitle=true;else if(!entered&&!historyTabTried)rememberHistoryTab(n,s,titleBounds);}
        if(t.equals("Statistiques")&&header)s.statsTitle=true;String labelText=t.isEmpty()&&n.getContentDescription()!=null?n.getContentDescription().toString().trim():t;if(!labelText.isEmpty()&&labelText.length()<=150&&s.labels.size()<1500){Rect b=new Rect();n.getBoundsInScreen(b);if(!b.isEmpty())s.labels.add(new Label(labelText,b));}if(n.isClickable()&&s.back==null){for(int i=0;i<n.getChildCount();i++){AccessibilityNodeInfo c=n.getChild(i);if(c!=null){if(source(c)&&"Back".contentEquals(c.getContentDescription()==null?"":c.getContentDescription()))s.back=AccessibilityNodeInfo.obtain(n);c.recycle();if(s.back!=null)break;}}}JSONArray a=direct(n);boolean cardShape=card(a),wholeCard=!cardShape||allDirectTextVisible(n);if(a.length()>0&&a.length()<=200&&wholeCard){boolean bounded=true;for(int j=0;j<a.length();j++)if(a.optString(j).length()>1000){bounded=false;break;}if(bounded)s.groups.put(a);}if(cardShape&&wholeCard&&a.toString().getBytes(StandardCharsets.UTF_8).length<=4096&&n.isClickable()){s.cards.add(AccessibilityNodeInfo.obtain(n));s.cardGroups.add(a);}if(n.isScrollable()){Rect nb=new Rect();n.getBoundsInScreen(nb);boolean vertical=hasAction(n,AccessibilityNodeInfo.AccessibilityAction.ACTION_SCROLL_DOWN)||hasAction(n,AccessibilityNodeInfo.AccessibilityAction.ACTION_SCROLL_UP);if(s.scroll==null||(vertical&&!hasAction(s.scroll,AccessibilityNodeInfo.AccessibilityAction.ACTION_SCROLL_DOWN)&&!hasAction(s.scroll,AccessibilityNodeInfo.AccessibilityAction.ACTION_SCROLL_UP))){if(s.scroll!=null)s.scroll.recycle();s.scroll=AccessibilityNodeInfo.obtain(n);}}for(int i=0;i<n.getChildCount();i++){AccessibilityNodeInfo c=n.getChild(i);if(c!=null){walk(c,s,depth+1);c.recycle();}}}
    /** The bottom navigation label is not a page title. Navigate once only via a verified, small clickable source node. */
    private void rememberHistoryTab(AccessibilityNodeInfo n,Scan s,Rect label){
        if(s.ambiguousTab||s.window.isEmpty()||label.isEmpty()||label.centerY()<s.window.top+s.window.height()*0.72)return;
        AccessibilityNodeInfo candidate=AccessibilityNodeInfo.obtain(n);
        try{
            for(int i=0;i<4&&candidate!=null;i++){
                if(!source(candidate)||!candidate.isVisibleToUser())return;
                Rect b=new Rect();candidate.getBoundsInScreen(b);
                if(candidate.isClickable()&&candidate.isEnabled()&&!b.isEmpty()&&b.contains(label)&&b.width()<=s.window.width()*0.48&&b.height()<=s.window.height()*0.25&&b.centerY()>=s.window.top+s.window.height()*0.72){
                    if(s.historyTab==null)s.historyTab=AccessibilityNodeInfo.obtain(candidate);
                    else if(!s.historyTab.equals(candidate)){s.historyTab.recycle();s.historyTab=null;s.ambiguousTab=true;}
                    return;
                }
                AccessibilityNodeInfo parent=candidate.getParent();candidate.recycle();candidate=parent;
            }
        }finally{if(candidate!=null)candidate.recycle();}
    }
    static boolean isHistory(boolean historyTitle,boolean statsTitle,boolean hasBack){return historyTitle&&!hasBack;}
    static boolean isDetail(boolean historyTitle,boolean statsTitle,boolean hasBack){return statsTitle&&hasBack&&!historyTitle;}
    private void diagnose(Scan s){String next=REVISION+"/"+PATCH+" phase="+phase+" ; historique="+isHistory(s.historyTitle,s.statsTitle,s.back!=null)+" ; détail="+isDetail(s.historyTitle,s.statsTitle,s.back!=null)+" ; cartes="+s.cards.size()+" ; groupes="+s.groups.length()+" ; résumés="+history.size()+" ; connus="+attempted.size()+" ; rapports="+details.length()+" ; secteurs="+sectorReadCount+" ; anomalies="+failures.length();if(!next.equals(diagnostic)){diagnostic=next;Log.i("MssHistoryBridge",next);}}
    private boolean scroll(Scan s,int action){return s.scroll!=null&&s.scroll.performAction(action);}
    private boolean scrollDetail(Scan s){if(s.scroll==null)return false;if(collectSectors&&Build.VERSION.SDK_INT>=35&&s.scroll.isGranularScrollingSupported()){Bundle args=new Bundle();args.putFloat(AccessibilityNodeInfo.ACTION_ARGUMENT_SCROLL_AMOUNT_FLOAT,.55f);if(s.scroll.performAction(AccessibilityNodeInfo.ACTION_SCROLL_FORWARD,args))return true;}return scroll(s,AccessibilityNodeInfo.ACTION_SCROLL_FORWARD);}
    private static String detailScreen(Scan s){StringBuilder b=new StringBuilder(s.groups.toString());for(Label l:s.labels)b.append('|').append(l.bounds.top/8).append(':').append(l.bounds.bottom/8);return b.toString();}
    private void waitAgain(String why){message=why;if(++retries>MAX_WAIT)pause(why+" Scan en pause.");else schedule(650);}
    /** On a recognized detail page, use only its actual Back control, never a global click. */
    private void returnHistory(Scan s){clearSectorState();chosen=null;detailPages=null;phase="return";retries=0;scrollPending=false;if(s.back==null||!s.back.performAction(AccessibilityNodeInfo.ACTION_CLICK)){pause("Retour historique impossible ; brouillon conservé.");return;}schedule(550);}
    private void rejectChosen(String reason,Scan s)throws Exception{
        if(chosen==null){stop("Carte perdue ; brouillon conservé.");return;}
        String key=chosen.toString();int tries=failedAttempts.containsKey(key)?failedAttempts.get(key)+1:1;failedAttempts.put(key,tries);
        if(tries>=2){attempted.add(key);rejected.add(key);JSONObject f=new JSONObject();f.put("date",chosen.optString(0));f.put("reason",reason);failures.put(f);message="Une rencontre ignorée ; poursuite du lot.";checkpoint();Log.i("MssHistoryBridge","Carte ignorée après deux tentatives: "+reason);}else{message="Nouvelle tentative prévue.";Log.i("MssHistoryBridge","Nouvelle tentative: "+reason);}
        if(isDetail(s.historyTitle,s.statsTitle,s.back!=null)){returnHistory(s);return;}
        if(isHistory(s.historyTitle,s.statsTitle,s.back!=null)){chosen=null;detailPages=null;phase="history";retries=0;schedule(250);return;}
        pause("Écran inattendu ; retour manuel nécessaire. Brouillon conservé.");
    }
    private void appendCurrentDetail()throws Exception{JSONObject d=new JSONObject();d.put("card",chosen);d.put("pages",detailPages);if(sectorResults.length()>0)d.put("sectors",sectorResults);boolean sectorsPartial=sectorResults.length()<(chosen.length()-3)/7;for(int i=0;i<sectorResults.length();i++){JSONObject o=sectorResults.optJSONObject(i);JSONObject hit=o==null?null:o.optJSONObject("hits");if(hit==null||hit.length()<63)sectorsPartial=true;}if(collectSectors&&sectorsPartial){JSONObject f=new JSONObject();f.put("date",chosen.optString(0));f.put("reason","Graphiques de secteurs non intégralement lisibles ; statistiques classiques conservées.");failures.put(f);}details.put(d);attempted.add(chosen.toString());}
    private void finishDetail(Scan s)throws Exception{appendCurrentDetail();message=details.length()+" rapport(s) lu(s).";checkpoint();if(checkpointBytes>=SOFT_CHECKPOINT_BYTES){stop("Lot volumineux : enregistre les parties puis lance un nouveau scan.");return;}if(scanLimitReached()){finishAndReturn(!quick&&!rejected.isEmpty()?"Nombre demandé atteint ; certains rapports sont indisponibles.":"Nombre demandé atteint.");return;}returnHistory(s);
    }
    private static boolean hasAction(AccessibilityNodeInfo n,AccessibilityNodeInfo.AccessibilityAction wanted){if(n==null)return false;for(AccessibilityNodeInfo.AccessibilityAction a:n.getActionList())if(a.getId()==wanted.getId())return true;return false;}
    private void clearSectorState(){if(sectorReader!=null){sectorReader.cancel();sectorReader=null;}sectorSection=false;sectorPage="";sectorDone.clear();sectorPageAttempts.clear();sectorResults=new JSONArray();}
    private static Rect windowBounds(AccessibilityNodeInfo root){Rect b=new Rect();AccessibilityWindowInfo w=root.getWindow();if(w!=null){try{w.getBoundsInScreen(b);}finally{w.recycle();}}if(b.isEmpty())root.getBoundsInScreen(b);return b;}
    private static class ChartAnchor {final int rank;final String name;final Rect heading,region;ChartAnchor(int rank,String name,Rect heading,Rect region){this.rank=rank;this.name=name;this.heading=new Rect(heading);this.region=new Rect(region);}}
    /** Chart association uses a visible rank + exact player label, not order of screenshots. */
    private List<ChartAnchor> anchors(Scan s,Rect win,JSONArray match){
        List<ChartAnchor> list=new ArrayList<>();if(match==null||s.scroll==null)return list;Rect viewport=new Rect();s.scroll.getBoundsInScreen(viewport);if(!viewport.intersect(win))return list;
        int titleBottom=-1;for(Label l:s.labels)if(l.text.equalsIgnoreCase("Hits dans le secteur")||l.text.equalsIgnoreCase("Hits in sector")){titleBottom=Math.max(titleBottom,l.bounds.bottom);}
        int minY=Math.max(viewport.top,titleBottom);
        List<ChartAnchor> heads=new ArrayList<>();
        for(int i=3;i<match.length();i+=7){int rank=(i-3)/7+1;String name=match.optString(i+1);for(Label label:s.labels){
            if(label.bounds.top<minY||label.bounds.bottom>viewport.bottom||label.bounds.left>viewport.left+viewport.width()*.5)continue;
            Rect head=null;if(label.text.equals(rank+". "+name)||label.text.equals(rank+".  "+name)){head=new Rect(label.bounds);}else if(label.text.equals(name))for(Label r:s.labels){if(r.text.equals(rank+".")&&r.bounds.right<=label.bounds.left+12&&label.bounds.left-r.bounds.right<viewport.width()*.10&&Math.abs(r.bounds.centerY()-label.bounds.centerY())<=Math.max(8,label.bounds.height()/2)){head=new Rect(label.bounds);head.union(r.bounds);break;}}
            if(head!=null)heads.add(new ChartAnchor(rank,name,head,viewport));
        }}
        heads.sort((a,b)->Integer.compare(a.heading.top,b.heading.top));
        for(int i=0;i<heads.size();i++){ChartAnchor a=heads.get(i);int bottom=viewport.bottom;if(i+1<heads.size())bottom=Math.min(bottom,heads.get(i+1).heading.top);Rect region=new Rect(viewport.left,a.heading.bottom,viewport.right,bottom);if(region.height()>=region.width()*.37)list.add(new ChartAnchor(a.rank,a.name,a.heading,region));}
        return list;
    }
    private boolean stillOnChart(JSONArray match,int windowId,ChartAnchor a){
        if(!running||chosen!=match||!phase.equals("detail")||SystemClock.elapsedRealtime()-started>LIMIT_MS)return false;
        AccessibilityNodeInfo root=getRootInActiveWindow();if(root==null)return false;Scan scan=new Scan();try{if(!source(root)||root.getWindowId()!=windowId)return false;walk(root,scan,0);if(!isDetail(scan.historyTitle,scan.statsTitle,scan.back!=null))return false;
            for(ChartAnchor x:anchors(scan,windowBounds(root),match))if(x.rank==a.rank&&x.name.equals(a.name)&&Math.abs(x.heading.top-a.heading.top)<=8&&Math.abs(x.region.bottom-a.region.bottom)<=12)return true;return false;
        }finally{scan.release();root.recycle();}
    }
    private boolean trySector(Scan s,AccessibilityNodeInfo root,String screen){
        if(sectorReader!=null)return true;
        for(Label l:s.labels)if(l.text.equalsIgnoreCase("Hits dans le secteur")||l.text.equalsIgnoreCase("Hits in sector"))sectorSection=true;
        if(!sectorSection||chosen==null)return false;
        if(!sectorPage.equals(screen)){sectorPage=screen;sectorPageAttempts.clear();}
        Rect win=windowBounds(root);int windowId=root.getWindowId();JSONArray match=chosen;
        for(ChartAnchor a:anchors(s,win,match)){if(sectorDone.contains(a.rank)||!sectorPageAttempts.add(a.rank))continue;
            message="Lecture des impacts par secteur.";
            sectorReader=new HistorySectorReader(this,windowId,win,a.region,()->stillOnChart(match,windowId,a),(hits,read,reason)->{
                sectorReader=null;if(!running||chosen!=match||!phase.equals("detail"))return;
                if(read)sectorDone.add(a.rank);if(!reason.isEmpty())Log.i("MssHistoryBridge","Graphique : "+reason);
                if(!hits.isEmpty())try{JSONObject item=new JSONObject();item.put("player",a.name);item.put("rank",a.rank);item.put("method","chart-visual-v1");item.put("hits",new JSONObject(hits));sectorResults.put(item);sectorReadCount+=hits.size();Log.i("MssHistoryBridge","Graphique lecteur : "+hits.size()+" secteurs documentés.");}catch(Exception ignored){}
                schedule(100);
            });
            // Avoid reentrant callback before the field is initialized.
            HistorySectorReader reader=sectorReader;h.post(()->{if(running&&sectorReader==reader)reader.start();});return true;
        }
        return false;
    }
    /** The source can reopen halfway down its history. Rewind once per launch/resume,
     * using only the verified scroll control and bounded no-progress detection. */
    private boolean rewindHistory(Scan s){
        if(!needsRewind)return false;
        String screen=s.groups.toString();
        if(rewindPending){
            if(screen.equals(rewindScreen)&&SystemClock.elapsedRealtime()-rewindAt<1800){schedule(300);return true;}
            if(screen.equals(rewindScreen))rewindStalls++;else rewindStalls=0;
            rewindPending=false;
        }
        if(rewindStalls>=2){needsRewind=false;return false;}
        if(rewindSteps>=MAX_REWIND_STEPS){pause("Retour en haut trop long. Remonte la liste manuellement puis reprends.");return true;}
        if(!scroll(s,AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD)){needsRewind=false;return false;}
        rewindSteps++;rewindScreen=screen;rewindAt=SystemClock.elapsedRealtime();rewindPending=true;
        message="Retour au début de l’historique.";schedule(650);return true;
    }
    private boolean scanLimitReached(){return summaryLimit>0&&history.size()>=summaryLimit&&(quick||attempted.containsAll(history.keySet()));}
    private void step(){if(!running)return;if(!entered&&SystemClock.elapsedRealtime()-started>=START_WAIT_MS){pauseStartup("Historique non ouvert après 30 s. Ouvre Tous les jeux, puis reprends depuis MSS.");return;}if(SystemClock.elapsedRealtime()-started>LIMIT_MS){pause("Limite de 15 minutes atteinte. Reprends ou enregistre le lot.");return;}
        AccessibilityNodeInfo root=getRootInActiveWindow();if(root==null){if(++retries>MAX_WAIT)pause("Fenêtre indisponible. Scan en pause.");else schedule(650);return;}if(!source(root)){root.recycle();if(entered){pause("Scan en pause : application source quittée. Brouillon conservé.");return;}schedule(750);return;}
        Scan s=new Scan();try{walk(root,s,0);diagnose(s);
            if(phase.equals("history")){
                if(!isHistory(s.historyTitle,s.statsTitle,s.back!=null)){
                    // A suspended scan may reopen on the source's statistics page. Only use its verified Back control.
                    if(!entered&&resumeNavigation&&isDetail(s.historyTitle,s.statsTitle,s.back!=null)){
                        resumeNavigation=false;entered=true;phase="return";retries=0;
                        if(!s.back.performAction(AccessibilityNodeInfo.ACTION_CLICK)){pause("Retour à l’historique nécessaire.");return;}
                        schedule(550);return;
                    }
                    if(!entered){
                        if(!historyTabTried&&s.historyTab!=null&&!s.ambiguousTab&&s.back==null){historyTabTried=true;message="Ouverture de Tous les jeux.";if(s.historyTab.performAction(AccessibilityNodeInfo.ACTION_CLICK)){schedule(850);return;}}
                        message="En attente de Tous les jeux.";schedule(750);return;
                    }waitAgain("Historique non reconnu.");return;
                }resumeNavigation=false;entered=true;retries=0;
                if(scanLimitReached()){finishAndReturn(!quick&&!rejected.isEmpty()?"Nombre demandé atteint ; certains rapports sont indisponibles.":"Nombre demandé atteint.");return;}
                if(!targets.isEmpty()&&attempted.containsAll(targets)){finishAndReturn("Sélection traitée. Vérifie le lot.");return;}
                if(checkpointBytes>=SOFT_CHECKPOINT_BYTES){stop("Lot volumineux : enregistre les parties avant de continuer.");return;}
                if(rewindHistory(s))return;
                if(details.length()>=MAX_MATCHES||history.size()>=MAX_SUMMARIES){stop("Limite du lot H2 atteinte. Charge et enregistre le lot.");return;}
                if(s.cardGroups.size()>100){pause("Trop de cartes visibles ; réduis la taille d’affichage ou utilise un autre écran.");return;}
                Set<String> seen=new HashSet<>();boolean changed=false;
                for(JSONArray a:s.cardGroups){String key=a.toString();if(!targets.isEmpty()&&!targets.contains(key))continue;if(!seen.add(key)){JSONObject f=new JSONObject();f.put("date",a.optString(0));f.put("reason","Deux cartes identiques : indiscernables");failures.put(f);history.remove(key);stop("Deux cartes identiques : vérification nécessaire.");return;}if(attempted.contains(key)&&!history.containsKey(key)&&skipped.add(key))knownSkipped++;if(history.size()<MAX_SUMMARIES&&(summaryLimit==0||history.size()<summaryLimit)&&!history.containsKey(key)&&!attempted.contains(key)){history.put(key,a);changed=true;}}
                if(changed)checkpoint();
                if(checkpointBytes>=SOFT_CHECKPOINT_BYTES){stop("Lot volumineux : enregistre les parties avant de continuer.");return;}
                if(scanLimitReached()){finishAndReturn(!quick&&!rejected.isEmpty()?"Nombre demandé atteint ; certains rapports sont indisponibles.":"Nombre demandé atteint.");return;}
                if(history.size()>=MAX_SUMMARIES){stop("Limite de 2 000 résumés atteinte.");return;}
                if(!quick)for(int i=0;i<s.cards.size();i++){JSONArray a=s.cardGroups.get(i);if(!history.containsKey(a.toString())||attempted.contains(a.toString())||(!targets.isEmpty()&&!targets.contains(a.toString())))continue;Rect r=new Rect();s.cards.get(i).getBoundsInScreen(r);if(r.height()<100)continue;clearSectorState();chosen=a;detailPages=new JSONArray();detailBytes=0;pages=0;headerBacks=0;lastScreen="";scrollPending=false;retries=0;if(s.cards.get(i).performAction(AccessibilityNodeInfo.ACTION_CLICK)){phase="detail";message="Lecture du détail.";Log.i("MssHistoryBridge","Carte ouverte, attente du détail.");schedule(650);return;}rejectChosen("Ouverture de carte refusée.",s);return;}
                String screen=s.groups.toString();
                if(scrollPending&&screen.equals(lastScreen)&&SystemClock.elapsedRealtime()-actionAt<1800){schedule(300);return;}
                if(!historyScreens.add(screen)){if(++stalledScrolls>=3){finishAndReturn("Défilement sans progression. Vérifie le lot dans MSS.");return;}}else stalledScrolls=0;
                if(++scrolls>MAX_HISTORY_SCROLLS){stop("Limite de parcours atteinte. Charge le lot dans MSS.");return;}
                if(!scroll(s,AccessibilityNodeInfo.ACTION_SCROLL_FORWARD)){if(++stalledScrolls>=3){finishAndReturn("Fin du parcours visible ou défilement indisponible. Vérifie le lot dans MSS.");return;}schedule(650);return;}
                lastScreen=screen;scrollPending=true;actionAt=SystemClock.elapsedRealtime();schedule(650);return;
            }
            if(phase.equals("detail")){
                if(!isDetail(s.historyTitle,s.statsTitle,s.back!=null)){if(++retries>MAX_WAIT)rejectChosen("Écran statistiques non reconnu.",s);else schedule(600);return;}
                if(pages==0){boolean match=false,hasHeader=false;for(int i=0;i<s.groups.length();i++){JSONArray a=s.groups.optJSONArray(i);if(card(a)){hasHeader=true;if(signature(a).equals(signature(chosen)))match=true;}}
                    if(!match){if(!hasHeader&&headerBacks<3&&scroll(s,AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD)){headerBacks++;schedule(650);return;}if(++retries>4)rejectChosen("Le détail ne correspond pas à la carte sélectionnée.",s);else schedule(600);return;}}
                String screen=collectSectors?detailScreen(s):s.groups.toString();
                if(scrollPending&&screen.equals(lastScreen)&&SystemClock.elapsedRealtime()-actionAt<1800){schedule(300);return;}
                retries=0;boolean newPage=!screen.equals(lastScreen);if(newPage){int pageBytes=s.groups.toString().getBytes(StandardCharsets.UTF_8).length;if(detailBytes+pageBytes>MAX_DETAIL_BYTES){if(pages==0){rejectChosen("Écran trop volumineux.",s);return;}JSONObject f=new JSONObject();f.put("date",chosen.optString(0));f.put("reason","Rapport volumineux : pages déjà lues conservées.");failures.put(f);finishDetail(s);return;}detailBytes+=pageBytes;detailPages.put(s.groups);lastScreen=screen;pages++;scrollPending=false;}
                // The graph is drawn, so horizontal changes may not change text groups at all.
                // Its own bounded state machine runs only after a verified match header.
                if(!collectSectors&&HistoryFastTables.complete(detailPages,chosen)){finishDetail(s);return;}
                if(collectSectors)try{if(trySector(s,root,screen))return;}catch(RuntimeException e){if(sectorReader!=null){sectorReader.cancel();sectorReader=null;}Log.w("MssHistoryBridge","Lecture graphique ignorée ; statistiques classiques conservées.");}
                if((newPage||!scrollPending)&&pages<MAX_PAGES&&scrollDetail(s)){scrollPending=true;actionAt=SystemClock.elapsedRealtime();schedule(650);return;}
                finishDetail(s);return;
            }
            if(phase.equals("return")){if(isHistory(s.historyTitle,s.statsTitle,s.back!=null)){phase="history";historyScreens.clear();scrollPending=false;retries=stalledScrolls=0;schedule(120);}else waitAgain("Retour à l’historique non confirmé.");}
        }catch(Exception e){Log.w("MssHistoryBridge","Erreur H2: "+e.getClass().getSimpleName());pause("Lecture interrompue ; dernier brouillon conservé si sauvegardé.");}finally{s.release();root.recycle();}
    }
}
