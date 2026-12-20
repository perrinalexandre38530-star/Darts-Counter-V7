package com.multisportsscoring.app;
import android.content.Intent;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name="MssHistoryBridge")
public class HistoryBridgePlugin extends Plugin {
    @PluginMethod public void status(PluginCall call){getActivity().runOnUiThread(()->{try{HistoryBridgeService s=HistoryBridgeService.active();JSObject out=new JSObject(HistoryBridgeService.snapshot(getContext(),call.getString("scope",""),Boolean.TRUE.equals(call.getBoolean("includeBundle",false))).toString());out.put("enabled",s!=null);out.put("revision",HistoryBridgeService.REVISION);call.resolve(out);}catch(Exception e){call.reject("État du pilote indisponible.");}});}
    @PluginMethod public void settings(PluginCall call){getActivity().runOnUiThread(()->{try{getActivity().startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS));call.resolve();}catch(Exception e){call.reject("Réglages indisponibles.");}});}
    @PluginMethod public void start(PluginCall call){getActivity().runOnUiThread(()->{HistoryBridgeService s=HistoryBridgeService.active();if(s==null){call.reject("Active MSS Bridge History dans les réglages Android.");return;}if(!Boolean.TRUE.equals(call.getBoolean("consent",false))){call.reject("Consentement nécessaire.");return;}Intent i=getContext().getPackageManager().getLaunchIntentForPackage(HistoryBridgeService.SOURCE);if(i==null){call.reject("Compteur de fléchettes introuvable.");return;}try{s.start(call.getString("scope",""),call.getArray("known"),Boolean.TRUE.equals(call.getBoolean("quick",false)));}catch(Exception e){call.reject(e.getMessage()==null?"Démarrage impossible.":e.getMessage());return;}try{getActivity().startActivity(i);call.resolve();}catch(Exception e){s.stop("Ouverture impossible.");call.reject("Ouverture impossible.");}});}
    @PluginMethod public void stop(PluginCall call){getActivity().runOnUiThread(()->{HistoryBridgeService s=HistoryBridgeService.active();if(s!=null&&s.owns(call.getString("scope","")))s.stop("Arrêt demandé.");call.resolve();});}
    @PluginMethod public void clear(PluginCall call){getActivity().runOnUiThread(()->{HistoryBridgeService s=HistoryBridgeService.active();try{String scope=call.getString("scope","");if(s!=null)s.clear(scope);else HistoryBridgeService.deleteCheckpoint(getContext(),scope);call.resolve();}catch(Exception e){call.reject("Brouillon non effacé.");}});}
}
