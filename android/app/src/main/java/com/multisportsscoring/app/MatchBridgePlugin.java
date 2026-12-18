package com.multisportsscoring.app;

import android.app.Activity;
import android.content.Intent;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Build;
import android.media.projection.MediaProjectionManager;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONObject;
import org.json.JSONArray;

/** Voluntary image selection, consented capture and authorized guest score relay. No image upload. */
@CapacitorPlugin(name = "MatchBridge")
public class MatchBridgePlugin extends Plugin {
    private static final int MAX_BYTES = 12 * 1024 * 1024;
    private long consentGeneration;
    private final AtomicBoolean busy = new AtomicBoolean(false);

    @PluginMethod
    public void scanScreenshot(PluginCall call) {
        if (!busy.compareAndSet(false, true)) { call.reject("Une analyse est déjà en cours."); return; }
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("image/*");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try { startActivityForResult(call, intent, "screenshotSelected"); }
        catch (Exception e) { busy.set(false); call.reject("Sélecteur Android indisponible."); }
    }

    @ActivityCallback
    private void screenshotSelected(PluginCall call, ActivityResult result) {
        if (call == null) { busy.set(false); return; }
        Intent data = result == null ? null : result.getData();
        Uri uri = data == null ? null : data.getData();
        if (result == null || result.getResultCode() != Activity.RESULT_OK || uri == null) {
            busy.set(false); JSObject out = new JSObject(); out.put("cancelled", true); call.resolve(out); return;
        }
        if (!"content".equals(uri.getScheme())) { busy.set(false); call.reject("Image non autorisée."); return; }
        // Decode off the UI thread, cap both encoded size and decoded dimensions.
        new Thread(() -> scan(call, uri), "mss-match-ocr").start();
    }

    private void scan(PluginCall call, Uri uri) {
        Bitmap bitmap = null;
        TextRecognizer recognizer = null;
        try {
            byte[] bytes;
            try (InputStream input = getContext().getContentResolver().openInputStream(uri);
                 ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                if (input == null) throw new IllegalArgumentException();
                byte[] buffer = new byte[16384]; int n;
                while ((n = input.read(buffer)) != -1) {
                    if (out.size() + n > MAX_BYTES) throw new IllegalArgumentException();
                    out.write(buffer, 0, n);
                }
                bytes = out.toByteArray();
            }
            BitmapFactory.Options options = new BitmapFactory.Options(); options.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(bytes, 0, bytes.length, options);
            if (options.outWidth < 1 || options.outHeight < 1 || options.outWidth > 20000 || options.outHeight > 20000) throw new IllegalArgumentException();
            int sample = 1;
            while (Math.max(options.outWidth, options.outHeight) / sample > 2400 ||
                    ((long)options.outWidth * options.outHeight) / sample / sample > 5000000L) sample *= 2;
            options.inJustDecodeBounds = false; options.inSampleSize = sample;
            bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.length, options);
            if (bitmap == null) throw new IllegalArgumentException();
            recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
            final Bitmap image = bitmap; final TextRecognizer engine = recognizer;
            engine.process(InputImage.fromBitmap(image, 0)).addOnCompleteListener(task -> {
                try {
                    if (!task.isSuccessful() || task.getResult() == null) { call.reject("Reconnaissance locale impossible."); return; }
                    String text = task.getResult().getText();
                    JSObject out = new JSObject(); out.put("cancelled", false);
                    out.put("text", text.substring(0, Math.min(12000, text.length()))); call.resolve(out);
                } finally { engine.close(); image.recycle(); busy.set(false); }
            });
        } catch (Exception | OutOfMemoryError e) {
            if (recognizer != null) recognizer.close(); if (bitmap != null) bitmap.recycle();
            busy.set(false); call.reject("Image illisible ou trop volumineuse (12 Mo maximum).");
        }
    }

    static MatchBridgeCalibration readCalibration(String raw) throws Exception {
        if(raw==null||raw.isEmpty())return null;
        if(raw.length()>4096)throw new IllegalArgumentException();
        JSONObject o=new JSONObject(raw);JSONArray names=o.getJSONArray("names");
        if(names.length()!=2)throw new IllegalArgumentException();
        JSONObject regions=o.getJSONObject("zones");int[][] zones=new int[6][4];
        for(int i=0;i<6;i++){
            JSONArray a=regions.getJSONArray(MatchBridgeCalibration.KEYS[i]);if(a.length()!=4)throw new IllegalArgumentException();
            for(int j=0;j<4;j++)zones[i][j]=strictInt(a.get(j));
        }
        if(!(names.get(0) instanceof String)||!(names.get(1) instanceof String))throw new IllegalArgumentException();
        return new MatchBridgeCalibration(strictInt(o.get("width")),strictInt(o.get("height")),strictInt(o.get("bestOf")),strictInt(o.get("startScore")),new String[]{names.getString(0),names.getString(1)},zones);
    }
    private static int strictInt(Object n){if(!(n instanceof Number)||((Number)n).doubleValue()!=((Number)n).intValue())throw new IllegalArgumentException();return ((Number)n).intValue();}

    @PluginMethod
    public void startAutoCapture(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (Build.VERSION.SDK_INT < 34) { call.reject("Capture pilote disponible à partir d’Android 14."); return; }
            if (MatchBridgeCaptureService.isBusy() || !busy.compareAndSet(false,true)) { call.reject("Une capture est déjà en cours."); return; }
            if (!MatchBridgeCaptureService.notificationsEnabled(getContext())) { busy.set(false);call.reject("Active les notifications MSS et le canal MSS BRIDGE dans les réglages Android.");return; }
            try {
                JSObject calibration=call.getObject("calibration");
                MatchBridgeCalibration checked=calibration==null?null:readCalibration(calibration.toString());
                JSObject relay=call.getObject("relay");
                if(relay!=null)new MatchBridgeAutoRelay(relay.toString(),checked);
                MediaProjectionManager manager = getContext().getSystemService(MediaProjectionManager.class);
                call.getData().put("_captureGeneration",++consentGeneration);
                startActivityForResult(call,manager.createScreenCaptureIntent(),"autoConsent");
            } catch (Exception e) { busy.set(false);call.reject("Autorisation de capture indisponible."); }
        });
    }

    @ActivityCallback
    private void autoConsent(PluginCall call, ActivityResult result) {
        busy.set(false);
        if(call==null)return;
        JSObject out=new JSObject();
        if(call.getData().optLong("_captureGeneration",-1)!=consentGeneration||result==null||result.getResultCode()!=Activity.RESULT_OK||result.getData()==null){out.put("cancelled",true);call.resolve(out);return;}
        try {
            if(MatchBridgeCaptureService.isBusy())throw new IllegalStateException();
            MatchBridgeCaptureService.clearSnapshot();MatchBridgeCaptureService.starting=true;MatchBridgeCaptureService.status="starting";
            Intent service=new Intent(getContext(),MatchBridgeCaptureService.class).putExtra("result",result.getResultCode()).putExtra("consent",result.getData());
            JSObject calibration=call.getObject("calibration");
            if(calibration!=null){readCalibration(calibration.toString());service.putExtra("calibration",calibration.toString());}
            JSObject relay=call.getObject("relay");
            if(relay!=null){
                new MatchBridgeAutoRelay(relay.toString(),calibration==null?null:readCalibration(calibration.toString()));
                service.putExtra("relay",relay.toString());
            }
            MatchBridgeCaptureService.relayStatus=relay==null?"":"waiting";MatchBridgeCaptureService.relayPublished=0;MatchBridgeCaptureService.relayScore="";
            getContext().startForegroundService(service);
            out.put("cancelled",false);call.resolve(out);
        }catch(Exception e){MatchBridgeCaptureService.starting=false;MatchBridgeCaptureService.status="error";if(!MatchBridgeCaptureService.relayStatus.isEmpty())MatchBridgeCaptureService.relayStatus="error";call.reject("Démarrage de capture impossible.");}
    }

    @PluginMethod
    public void autoCaptureStatus(PluginCall call) {
        getActivity().runOnUiThread(()->{
            JSObject out=new JSObject();out.put("supported",Build.VERSION.SDK_INT>=34);out.put("active",MatchBridgeCaptureService.running||MatchBridgeCaptureService.starting);
            out.put("autoRelaySupported",Build.VERSION.SDK_INT>=34);out.put("relayStatus",MatchBridgeCaptureService.relayStatus);out.put("published",MatchBridgeCaptureService.relayPublished);out.put("relayScore",MatchBridgeCaptureService.relayScore);
            out.put("status",MatchBridgeCaptureService.status);out.put("ready",MatchBridgeCaptureService.hasSnapshot());call.resolve(out);
        });
    }

    @PluginMethod
    public void stopAutoCapture(PluginCall call) {
        getActivity().runOnUiThread(()->{
            consentGeneration++;
            String rows=MatchBridgeCaptureService.stopSession(getContext(),Boolean.TRUE.equals(call.getBoolean("keep",false)));
            JSObject out=new JSObject();out.put("text",rows==null?"":rows);call.resolve(out);
        });
    }

    /** Explicit guest relay actions only. No raw image/OCR text, no redirects, no token persistence. */
    @PluginMethod
    public void guestLiveRequest(PluginCall call) {
        final String publicId = call.getString("publicId", "");
        final String matchId = call.getString("matchId", "");
        final String token = call.getString("token", "");
        final JSObject body = call.getObject("body");
        if (!publicId.matches("tour-public-[0-9a-f-]{36}") || matchId.isEmpty() || matchId.length() > 120 ||
            !token.matches("[0-9a-f]{64}") || body == null || !body.optString("action").matches("info|live-state|live-publish")) {
            call.reject("Requête LIVE invalide."); return;
        }
        final byte[] payload = body.toString().getBytes(StandardCharsets.UTF_8);
        if (payload.length > 4096) { call.reject("Requête LIVE trop volumineuse."); return; }
        new Thread(() -> {
            HttpURLConnection connection = null;
            try {
                Uri target = new Uri.Builder().scheme("https").authority("multisports-scoring.pages.dev")
                    .appendPath("api").appendPath("public-competitions").appendPath(publicId).appendPath("match-connect")
                    .appendQueryParameter("matchId", matchId).build();
                connection = (HttpURLConnection) new URL(target.toString()).openConnection();
                connection.setInstanceFollowRedirects(false);
                connection.setConnectTimeout(10000); connection.setReadTimeout(10000);
                connection.setUseCaches(false); connection.setRequestMethod("POST"); connection.setDoOutput(true);
                connection.setRequestProperty("Content-Type", "application/json");
                connection.setRequestProperty("Accept", "application/json");
                connection.setRequestProperty("x-mss-guest-token", token);
                connection.setFixedLengthStreamingMode(payload.length);
                try (OutputStream out = connection.getOutputStream()) { out.write(payload); }
                int status = connection.getResponseCode();
                if (status >= 300 && status < 400) { call.reject("Redirection LIVE refusée."); return; }
                try (InputStream input = status >= 400 ? connection.getErrorStream() : connection.getInputStream();
                     ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                    if (input == null) { call.reject("Réponse LIVE indisponible."); return; }
                    byte[] buffer = new byte[4096]; int n;
                    while ((n = input.read(buffer)) != -1) {
                        if (out.size() + n > 65536) throw new IllegalArgumentException();
                        out.write(buffer, 0, n);
                    }
                    JSObject response = new JSObject(new String(out.toByteArray(), StandardCharsets.UTF_8));
                    if (status < 200 || status >= 300 || !response.optBoolean("ok", false)) {
                        String error = response.optString("error", "Requête LIVE refusée.");
                        call.reject(error.substring(0, Math.min(error.length(), 200))); return;
                    }
                    call.resolve(response);
                }
            } catch (Exception e) { call.reject("Connexion LIVE impossible. Actualise avant de réessayer."); }
            finally { if (connection != null) connection.disconnect(); }
        }, "mss-guest-live").start();
    }

    @PluginMethod
    public void copyDraft(PluginCall call) {
        String text = call.getString("text", "");
        if (text.isEmpty() || text.length() > 4096) { call.reject("Brouillon invalide."); return; }
        getActivity().runOnUiThread(() -> {
            try {
                ClipboardManager clipboard = (ClipboardManager)getContext().getSystemService(Context.CLIPBOARD_SERVICE);
                if (clipboard == null) { call.reject("Presse-papiers indisponible."); return; }
                clipboard.setPrimaryClip(ClipData.newPlainText("MSS LIVE – brouillon", text)); call.resolve();
            } catch (Exception e) { call.reject("Copie impossible."); }
        });
    }
}
