package com.multisportsscoring.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.Image;
import android.media.ImageReader;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;
import android.view.WindowManager;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.Text;
import java.util.ArrayList;
import java.util.List;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

/** Explicit foreground capture. Optional session-only relay of calibrated scores; no file writes or raw OCR retention. */
public final class MatchBridgeCaptureService extends Service {
    static final String CHANNEL = "mss_match_bridge_capture";
    static final String STOP = "com.multisportsscoring.app.MATCH_BRIDGE_STOP";
    static final long SESSION_MS = 120_000L, FRESH_MS = 15_000L, PERIOD_MS = 2_500L;
    private static final int NOTICE = 7812;
    // All service and plugin access is on the main looper.
    static boolean starting, running;
    private static MatchBridgeCaptureService instance;
    static String status = "inactive", relayStatus="";
    static int relayPublished;
    static String relayScore="";
    private static String snapshot;
    private static long snapshotAt;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private MediaProjection projection;
    private VirtualDisplay display;
    private ImageReader reader;
    private TextRecognizer recognizer;
    private MatchBridgeCalibration calibration;
    private volatile boolean closed;
    private boolean inFlight, visible = true, relayInFlight;
    private MatchBridgeAutoRelay relay;
    private volatile String eligibleRows;
    private volatile long eligibleAt;
    private long sessionAt,lastStableAt,lastDispatchAt,invalidSince;
    private int width, height, density, generation;
    private String previous, accepted;
    private long previousAt, lastFrameTimestamp = -1;
    private final Runnable tick = new Runnable() {
        @Override public void run() { if (closed) return; sample(); if (!closed) handler.postDelayed(this, PERIOD_MS); }
    };
    static void channel(Context context) {
        NotificationManager nm = context.getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(CHANNEL,"MSS BRIDGE – capture locale",NotificationManager.IMPORTANCE_LOW));
    }
    static boolean notificationsEnabled(Context context) {
        channel(context);
        NotificationManager nm = context.getSystemService(NotificationManager.class);
        return nm.areNotificationsEnabled() && nm.getNotificationChannel(CHANNEL).getImportance() != NotificationManager.IMPORTANCE_NONE;
    }
    static boolean isBusy() { return starting || running || instance != null; }
    static void clearSnapshot() { snapshot = null; snapshotAt = 0; }
    static String takeSnapshot() {
        String result = snapshot != null && SystemClock.elapsedRealtime() - snapshotAt <= FRESH_MS ? snapshot : null;
        clearSnapshot(); return result;
    }
    static boolean hasSnapshot() { return snapshot != null && SystemClock.elapsedRealtime() - snapshotAt <= FRESH_MS; }
    static String stopSession(Context context, boolean keep) {
        String result = keep && (instance==null || instance.relay==null) ? takeSnapshot() : null;
        clearSnapshot();
        if(instance!=null) instance.finish("stopped");
        else { starting=false;running=false;status="stopped";if(!relayStatus.isEmpty())relayStatus="stopped";context.stopService(new Intent(context,MatchBridgeCaptureService.class)); }
        return result;
    }
    @Override public void onCreate(){super.onCreate();instance=this;}
    @Override public IBinder onBind(Intent intent) { return null; }
    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && STOP.equals(intent.getAction())) { finish("stopped"); return START_NOT_STICKY; }
        if (running) return START_NOT_STICKY;
        try {
            if (Build.VERSION.SDK_INT < 34 || intent == null || !starting) throw new IllegalStateException();
            calibration=MatchBridgePlugin.readCalibration(intent.getStringExtra("calibration"));
            String relayConfig=intent.getStringExtra("relay");
            if(relayConfig!=null)relay=new MatchBridgeAutoRelay(relayConfig,calibration);
            intent.removeExtra("relay");
            channel(this);
            PendingIntent stop = PendingIntent.getService(this, NOTICE, new Intent(this, MatchBridgeCaptureService.class).setAction(STOP), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            Notification notification = new Notification.Builder(this, CHANNEL)
                .setSmallIcon(android.R.drawable.ic_menu_camera).setContentTitle("MSS BRIDGE – capture active")
                .setContentText(relay==null?"Analyse locale, 2 minutes maximum. Arrêt à tout moment.":"LIVE provisoire automatique, 15 minutes maximum. Arrêt à tout moment.")
                .setOngoing(true).setOnlyAlertOnce(true).addAction(new Notification.Action.Builder(android.R.drawable.ic_menu_close_clear_cancel,"ARRÊTER",stop).build()).build();
            startForeground(NOTICE, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
            if (!notificationsEnabled(this)) throw new IllegalStateException();
            Intent consent = intent.getParcelableExtra("consent", Intent.class);
            if (consent == null) throw new IllegalStateException();
            MediaProjectionManager manager = getSystemService(MediaProjectionManager.class);
            projection = manager.getMediaProjection(intent.getIntExtra("result", 0), consent);
            if (projection == null) throw new IllegalStateException();
            projection.registerCallback(new MediaProjection.Callback() {
                @Override public void onStop() { finish("system-stopped"); }
                @Override public void onCapturedContentResize(int w,int h) { if (!closed) try { resize(w,h); } catch (RuntimeException e) { finish("error"); } }
                @Override public void onCapturedContentVisibilityChanged(boolean isVisible) { visible = isVisible; if(!isVisible){previous=null;generation++;eligibleRows=null;if(relay!=null&&lastStableAt>0)finish("lost");} }
            }, handler);
            density = getResources().getDisplayMetrics().densityDpi;
            Rect bounds = getSystemService(WindowManager.class).getMaximumWindowMetrics().getBounds();
            int[] size = bounded(bounds.width(), bounds.height()); width=size[0];height=size[1];
            reader = ImageReader.newInstance(width,height,PixelFormat.RGBA_8888,2);
            display = projection.createVirtualDisplay("MSS Bridge",width,height,density,DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,reader.getSurface(),null,handler);
            if (display == null) throw new IllegalStateException();
            recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
            starting=false;running=true;status="running";clearSnapshot();
            sessionAt=SystemClock.elapsedRealtime();handler.post(tick);handler.postDelayed(()->finish("expired"),relay==null?SESSION_MS:900_000L);
        } catch (Exception | OutOfMemoryError e) { finish("error"); }
        return START_NOT_STICKY;
    }
    private int[] bounded(int w,int h) {
        if(w<=0||h<=0) throw new IllegalArgumentException();
        double ratio=Math.min(1.0,1600.0/Math.max(w,h));
        return new int[]{Math.max(1,(int)(w*ratio)),Math.max(1,(int)(h*ratio))};
    }
    private void resize(int w,int h) {
        int[] size=bounded(w,h); if(size[0]==width&&size[1]==height)return;
        generation++;previous=null;lastFrameTimestamp=-1;clearSnapshot();eligibleRows=null;
        if(relay!=null&&lastStableAt>0){finish("lost");return;}
        if(display==null)return;
        ImageReader next=ImageReader.newInstance(size[0],size[1],PixelFormat.RGBA_8888,2);
        try {display.setSurface(null);display.resize(size[0],size[1],density);display.setSurface(next.getSurface());}
        catch(RuntimeException e){next.close();throw e;}
        if(reader!=null)reader.close();reader=next;width=size[0];height=size[1];
    }
    private MatchBridgeFrame calibratedFrame(Text text,int w,int h){
        if(calibration==null)return MatchBridgeFrame.parse(text.getText());
        List<MatchBridgeCalibration.Line> lines=new ArrayList<>();
        for(Text.TextBlock block:text.getTextBlocks())for(Text.Line line:block.getLines()){
            Rect r=line.getBoundingBox();if(r!=null)lines.add(new MatchBridgeCalibration.Line(line.getText(),r.left,r.top,r.right,r.bottom));
        }
        return calibration.parse(lines,w,h);
    }
    private void sample() {
        if(reader==null)return;
        long tickAt=SystemClock.elapsedRealtime();
        if(relay!=null&&(lastStableAt==0?tickAt-sessionAt>45_000L:invalidSince>0&&tickAt-invalidSince>FRESH_MS)){finish("lost");return;}
        if(!notificationsEnabled(this)){finish("stopped");return;}
        Bitmap frame=null;
        try (Image image=reader.acquireLatestImage()) {
            if(image==null||!visible||inFlight||image.getTimestamp()==lastFrameTimestamp)return;
            lastFrameTimestamp=image.getTimestamp();
            Image.Plane plane=image.getPlanes()[0];
            if(plane.getPixelStride()!=4) return;
            int paddedWidth=plane.getRowStride()/4;
            if(paddedWidth<width||paddedWidth>width+1024)return;
            Bitmap padded=Bitmap.createBitmap(paddedWidth,height,Bitmap.Config.ARGB_8888);
            try {padded.copyPixelsFromBuffer(plane.getBuffer());frame=Bitmap.createBitmap(padded,0,0,width,height);}
            finally {if(frame!=padded)padded.recycle();}
        } catch(Exception|OutOfMemoryError e){if(frame!=null)frame.recycle();previous=null;eligibleRows=null;if(invalidSince==0)invalidSince=SystemClock.elapsedRealtime();return;}
        if(frame==null)return;
        final Bitmap bitmap=frame;final int epoch=generation;
        inFlight=true;
        try {
            recognizer.process(InputImage.fromBitmap(bitmap,0)).addOnCompleteListener(task->{
                try {
                    if(closed||epoch!=generation||!visible)return;
                    MatchBridgeFrame result=task.isSuccessful()&&task.getResult()!=null?calibratedFrame(task.getResult(),bitmap.getWidth(),bitmap.getHeight()):null;
                    long now=SystemClock.elapsedRealtime();
                    if(result==null){previous=null;eligibleRows=null;if(invalidSince==0)invalidSince=now;return;}
                    if(!result.rows.equals(previous)){clearSnapshot();eligibleRows=null;if(invalidSince==0)invalidSince=now;}
                    else if(now-previousAt<=10_000L){
                        if(calibration!=null&&!calibration.acceptsTransition(accepted,result.rows)){finish("anomaly");return;}
                        accepted=result.rows;snapshot=result.rows;snapshotAt=now;
                        if(relay!=null){eligibleAt=now;eligibleRows=result.rows;lastStableAt=now;invalidSince=0;dispatch(result.rows,now);}
                    }
                    previous=result.rows;previousAt=now;
                } finally {bitmap.recycle();inFlight=false;}
            });
        } catch(Exception e){bitmap.recycle();inFlight=false;previous=null;eligibleRows=null;if(invalidSince==0)invalidSince=SystemClock.elapsedRealtime();}
    }
    private void dispatch(String rows,long now) {
        if(relayInFlight||now-lastDispatchAt<2500L||relay.isDuplicate(rows))return;
        relayInFlight=true;lastDispatchAt=now;relayStatus="publishing";
        MatchBridgeAutoRelay client=relay;
        new Thread(()->{
            String outcome;
            try{outcome=client.publish(rows,()->!closed&&rows.equals(eligibleRows)&&SystemClock.elapsedRealtime()-eligibleAt<=FRESH_MS);}
            catch(MatchBridgeAutoRelay.RelayFailure e){outcome=e.code;}
            catch(java.io.IOException e){outcome="network";}
            catch(Exception e){outcome="conflict";}
            final String result=outcome;
            handler.post(()->{
                if(closed)return;
                relayInFlight=false;relayPublished=client.published;relayStatus=result;
                if("published".equals(result)||"finished".equals(result)){
                    MatchBridgeAutoScore s=MatchBridgeAutoScore.read(rows);
                    relayScore="Legs "+s.la+" – "+s.lb+(s.ended(client.need)?"":" · Restants "+s.ra+" – "+s.rb);
                }
                if(!"published".equals(result))finish(result);
            });
        },"mss-auto-live").start();
    }
    private void finish(String reason) {
        if(closed)return;closed=true;starting=false;running=false;status=reason;clearSnapshot();previous=null;eligibleRows=null;
        if(relay!=null){relay.cancel();relayPublished=relay.published;relayStatus=reason;relay=null;}
        else if("waiting".equals(relayStatus))relayStatus=reason;
        handler.removeCallbacksAndMessages(null);
        if(display!=null){display.release();display=null;}
        if(reader!=null){reader.close();reader=null;}
        if(projection!=null){MediaProjection p=projection;projection=null;p.stop();}
        if(recognizer!=null){recognizer.close();recognizer=null;}
        calibration=null;accepted=null;
        stopForeground(STOP_FOREGROUND_REMOVE);stopSelf();
    }
    @Override public void onDestroy(){finish("stopped");if(instance==this)instance=null;super.onDestroy();}
}
