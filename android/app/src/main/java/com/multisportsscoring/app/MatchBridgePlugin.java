package com.multisportsscoring.app;

import android.app.Activity;
import android.content.Intent;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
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
import java.util.concurrent.atomic.AtomicBoolean;

/** Explicit image selection only. No screen monitoring, media permissions, file retention or network upload. */
@CapacitorPlugin(name = "MatchBridge")
public class MatchBridgePlugin extends Plugin {
    private static final int MAX_BYTES = 12 * 1024 * 1024;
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
