package com.multisportsscoring.app;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name="MssHistoryBridge")
public class HistoryBridgePlugin extends Plugin {
    /** Query the one operational connector, never enumerate installed apps. */
    @PluginMethod public void sourceInfo(PluginCall call){getActivity().runOnUiThread(()->{
        JSObject out=new JSObject();out.put("installed",false);out.put("revision",HistoryBridgeService.REVISION);out.put("patch",HistoryBridgeService.PATCH);out.put("sectorCapture",Build.VERSION.SDK_INT>=34);
        try{PackageManager pm=getContext().getPackageManager();ApplicationInfo app=pm.getApplicationInfo(HistoryBridgeService.SOURCE,0);if(pm.getLaunchIntentForPackage(HistoryBridgeService.SOURCE)!=null){out.put("installed",true);out.put("label",pm.getApplicationLabel(app).toString());Drawable icon=pm.getApplicationIcon(app);Bitmap bmp=Bitmap.createBitmap(96,96,Bitmap.Config.ARGB_8888);try{icon.setBounds(0,0,96,96);icon.draw(new Canvas(bmp));ByteArrayOutputStream bytes=new ByteArrayOutputStream();if(bmp.compress(Bitmap.CompressFormat.PNG,100,bytes))out.put("icon","data:image/png;base64,"+Base64.encodeToString(bytes.toByteArray(),Base64.NO_WRAP));}finally{bmp.recycle();}}}catch(Exception ignored){}call.resolve(out);
    });}
    @PluginMethod public void status(PluginCall call){getActivity().runOnUiThread(()->{try{HistoryBridgeService s=HistoryBridgeService.active();JSObject out=new JSObject(HistoryBridgeService.snapshot(getContext(),call.getString("scope",""),Boolean.TRUE.equals(call.getBoolean("includeBundle",false))).toString());out.put("enabled",s!=null);out.put("revision",HistoryBridgeService.REVISION);out.put("patch",HistoryBridgeService.PATCH);call.resolve(out);}catch(Exception e){call.reject("État du pilote indisponible.");}});}
    @PluginMethod public void settings(PluginCall call){getActivity().runOnUiThread(()->{try{getActivity().startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS));call.resolve();}catch(Exception e){call.reject("Réglages indisponibles.");}});}
    @PluginMethod public void start(PluginCall call){getActivity().runOnUiThread(()->{HistoryBridgeService s=HistoryBridgeService.active();if(s==null){call.reject("Active MSS Bridge History dans les réglages Android.");return;}if(!Boolean.TRUE.equals(call.getBoolean("consent",false))){call.reject("Consentement nécessaire.");return;}Intent i=getContext().getPackageManager().getLaunchIntentForPackage(HistoryBridgeService.SOURCE);if(i==null){call.reject("Compteur de fléchettes introuvable.");return;}try{s.start(call.getString("scope",""),call.getArray("known"),Boolean.TRUE.equals(call.getBoolean("quick",false)),Boolean.TRUE.equals(call.getBoolean("sectors",false)),call.getArray("targets"),call.getInt("limit",0),Boolean.TRUE.equals(call.getBoolean("resume",false)),Boolean.TRUE.equals(call.getBoolean("autoReturn",false)));}catch(Exception e){call.reject(e.getMessage()==null?"Démarrage impossible.":e.getMessage());return;}try{getActivity().startActivity(i);call.resolve();}catch(Exception e){s.stop("Ouverture impossible.");call.reject("Ouverture impossible.");}});}
    @PluginMethod public void stop(PluginCall call){getActivity().runOnUiThread(()->{HistoryBridgeService s=HistoryBridgeService.active();if(s!=null&&s.owns(call.getString("scope","")))s.pause("Pause demandée.");call.resolve();});}
    @PluginMethod public void clear(PluginCall call){getActivity().runOnUiThread(()->{HistoryBridgeService s=HistoryBridgeService.active();try{String scope=call.getString("scope","");String expected=call.getString("expectedSession","");if(!expected.isEmpty()&&!expected.equals(HistoryBridgeService.snapshot(getContext(),scope,false).optString("sessionToken"))){call.reject("Le lot a changé. Recharge les résultats avant de le clore.");return;}if(s!=null)s.clear(scope);else HistoryBridgeService.deleteCheckpoint(getContext(),scope);call.resolve();}catch(Exception e){call.reject("Brouillon non effacé.");}});}
}
