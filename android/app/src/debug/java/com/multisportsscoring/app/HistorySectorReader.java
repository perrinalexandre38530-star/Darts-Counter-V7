package com.multisportsscoring.app;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.graphics.Bitmap;
import android.graphics.Path;
import android.graphics.Rect;
import android.hardware.HardwareBuffer;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Pilot-only chart reader. Capture only the explicitly selected app window on Android 14+.
 * Raw bitmaps never enter a checkpoint, archive, file, log or network request.
 * Horizontal movement is restricted to the verified graph interior; no taps or global gestures.
 */
final class HistorySectorReader {
    interface Guard { boolean stillOnChart(); }
    interface Done { void complete(Map<String,Integer> hits, boolean chartRead, String reason); }
    private static final int MAX_LEFT=12, MAX_RIGHT=14;
    private static final long TIMEOUT_MS=75000L;
    private final AccessibilityService service;
    private final Handler handler=new Handler(Looper.getMainLooper());
    private final int windowId;
    private final Rect window,region;
    private final Guard guard;
    private final Done done;
    private final Map<String,Integer> hits=new LinkedHashMap<>();
    private final Set<String> conflicts=new HashSet<>();
    private TextRecognizer recognizer;
    private boolean closed=false,readAny=false,right=false;
    private int leftMoves=0,rightMoves=0,stalls=0,readFailures=0;
    private String reason="";
    private String previous="";
    private final Runnable timeout=()->{reason="Temps maximal du graphique atteint.";finish();};
    private SectorChartMath.Box chartBox;
    private Bitmap processing;
    HistorySectorReader(AccessibilityService service,int windowId,Rect window,Rect region,Guard guard,Done done){
        this.service=service;this.windowId=windowId;this.window=new Rect(window);this.region=new Rect(region);this.guard=guard;this.done=done;
    }
    void start(){if(Build.VERSION.SDK_INT<34){finish();return;}try{recognizer=TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);handler.postDelayed(timeout,TIMEOUT_MS);capture();}catch(Exception e){finish();}}
    void cancel(){close(false);}
    private void finish(){close(true);}
    private void close(boolean notify){if(closed)return;closed=true;handler.removeCallbacksAndMessages(null);if(recognizer!=null){try{recognizer.close();}catch(Exception ignored){}}// An in-flight MLKit task still owns its bitmap; callback recycles it.
        if(notify)done.complete(new LinkedHashMap<>(hits),readAny,reason);}
    private boolean ready(){try{return !closed&&guard.stillOnChart();}catch(RuntimeException e){reason="Ancrage du graphique indisponible.";return false;}}
    private void capture(){
        if(!ready()){reason="Graphique ou fenêtre source quitté.";finish();return;}
        if(Build.VERSION.SDK_INT<34){finish();return;}
        try{service.takeScreenshotOfWindow(windowId,service.getMainExecutor(),new AccessibilityService.TakeScreenshotCallback(){
            @Override public void onSuccess(AccessibilityService.ScreenshotResult result){
                HardwareBuffer hardware=result.getHardwareBuffer();Bitmap wrapped=null,full=null;
                try{
                    if(!ready())return;
                    wrapped=Bitmap.wrapHardwareBuffer(hardware,result.getColorSpace());if(wrapped==null)return;
                    // A coordinate mismatch is never corrected by guessing offsets.
                    if(wrapped.getWidth()!=window.width()||wrapped.getHeight()!=window.height()||wrapped.getWidth()>3000||wrapped.getHeight()>4000){reason="Dimensions de fenêtre non concordantes.";return;}
                    full=wrapped.copy(Bitmap.Config.ARGB_8888,false);if(full==null)return;
                    // Only allocate pixels for the verified graph region, not the entire display.
                    int left=Math.max(0,region.left-window.left),top=Math.max(0,region.top-window.top);
                    int right=Math.min(full.getWidth(),region.right-window.left),bottom=Math.min(full.getHeight(),region.bottom-window.top);
                    int w=right-left,h=bottom-top;
                    if(w<=0||h<=0||(long)w*h>3_000_000L){reason="Zone graphique trop grande.";return;}
                    int[] data=new int[w*h];full.getPixels(data,0,w,left,top,w,h);
                    SectorChartMath.Box local=SectorChartMath.findChart(w,h,data,new SectorChartMath.Box(0,0,w,h));
                    SectorChartMath.Box box=local==null?null:new SectorChartMath.Box(local.left+left,local.top+top,local.right+left,local.bottom+top);
                    if(box==null){reason="Graphique non visible en entier.";return;}
                    // In a horizontal sweep the graph must not move vertically or change size.
                    if(chartBox!=null&&(Math.abs(chartBox.top-box.top)>8||Math.abs(chartBox.bottom-box.bottom)>8||Math.abs(chartBox.left-box.left)>8||Math.abs(chartBox.right-box.right)>8)){reason="Position du graphique modifiée.";return;}
                    chartBox=box;
                    Bitmap crop=Bitmap.createBitmap(full,box.left,box.top,box.width(),box.height());
                    if(crop==full)full=null;else{full.recycle();full=null;}
                    processing=crop;read(crop);
                }catch(OutOfMemoryError e){reason="Mémoire graphique insuffisante ; statistiques conservées.";}catch(Exception ignored){}finally{if(full!=null)full.recycle();if(wrapped!=null)wrapped.recycle();hardware.close();if(processing==null&&!closed)finish();}
            }
            @Override public void onFailure(int errorCode){reason="Capture de fenêtre indisponible ("+errorCode+").";finish();}
        });}catch(Exception e){finish();}
    }
    private void read(Bitmap crop){
        try{recognizer.process(InputImage.fromBitmap(crop,0)).addOnCompleteListener(service.getMainExecutor(),task->{
            SectorChartMath.Reading result=null;
            try{if(ready()&&task.isSuccessful()&&task.getResult()!=null){List<SectorChartMath.Token> tokens=new ArrayList<>();
                for(Text.TextBlock block:task.getResult().getTextBlocks())for(Text.Line line:block.getLines())for(Text.Element element:line.getElements()){Rect b=element.getBoundingBox();if(b!=null)tokens.add(new SectorChartMath.Token(element.getText(),b.left,b.top,b.right,b.bottom));}
                int w=crop.getWidth(),h=crop.getHeight();int[] data=new int[w*h];crop.getPixels(data,0,w,0,0,w,h);result=SectorChartMath.read(w,h,data,tokens);}}
            catch(OutOfMemoryError e){reason="Mémoire graphique insuffisante ; statistiques conservées.";finish();}catch(Exception ignored){}finally{processing=null;crop.recycle();}
            if(closed)return;if(result==null){reason="Graduations non reconnues.";if(++readFailures<=1&&ready()){handler.postDelayed(()->capture(),450);return;}readFailures=0;if(readAny&&ready()&&(!right?leftMoves<MAX_LEFT:rightMoves<MAX_RIGHT)){move(right);return;}finish();return;}readFailures=0;reason="";readAny=true;
            for(Map.Entry<String,Integer> e:result.hits.entrySet()){String k=e.getKey();if(conflicts.contains(k))continue;Integer old=hits.get(k);if(old!=null&&!old.equals(e.getValue())){hits.remove(k);conflicts.add(k);}else hits.put(k,e.getValue());}
            if(hits.size()>=63){finish();return;}
            if(result.fingerprint.equals(previous))stalls++;else stalls=0;previous=result.fingerprint;
            if(!right&&(stalls>=2||leftMoves>=MAX_LEFT)){right=true;stalls=0;previous="";}
            if(right&&(stalls>=2||rightMoves>=MAX_RIGHT)){finish();return;}
            move(right);
        });}catch(OutOfMemoryError e){processing=null;crop.recycle();reason="Mémoire graphique insuffisante ; statistiques conservées.";finish();}catch(Exception e){processing=null;crop.recycle();finish();}
    }
    private void move(boolean toRight){
        if(!ready()||chartBox==null){finish();return;}
        // Always a straight horizontal drag, well within the recognized plot (not axis, header or Delete).
        float left=window.left+chartBox.left+chartBox.width()*.22f,rightEdge=window.left+chartBox.left+chartBox.width()*.78f;
        float y=window.top+chartBox.top+chartBox.height()*.48f;
        if(!region.contains((int)left,(int)y)||!region.contains((int)rightEdge,(int)y)){finish();return;}
        Path path=new Path();path.moveTo(toRight?rightEdge:left,y);path.lineTo(toRight?left:rightEdge,y);
        GestureDescription g=new GestureDescription.Builder().addStroke(new GestureDescription.StrokeDescription(path,0,520)).build();
        if(toRight)rightMoves++;else leftMoves++;
        try{boolean sent=service.dispatchGesture(g,new AccessibilityService.GestureResultCallback(){
            @Override public void onCompleted(GestureDescription gestureDescription){if(!closed)handler.postDelayed(()->capture(),550);}
            @Override public void onCancelled(GestureDescription gestureDescription){reason="Défilement horizontal annulé.";finish();}
        },handler);if(!sent)finish();}catch(Exception e){finish();}
    }
}
