package com.multisportsscoring.app;
import android.app.NotificationManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.media.MediaMetadata;
import android.media.session.MediaController;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;

@CapacitorPlugin(name="MusicConnect")
public final class MusicConnectPlugin extends Plugin {
    private static final String YTM="com.google.android.apps.youtube.music";
    private ComponentName listener(){return new ComponentName(getContext(),MusicConnectListenerService.class);}
    private boolean enabled(){return getContext().getSharedPreferences("mss_music_connect",Context.MODE_PRIVATE).getBoolean("enabled",false);}
    private boolean granted(){
        NotificationManager m=getContext().getSystemService(NotificationManager.class);
        if(Build.VERSION.SDK_INT>=28)return m!=null&&m.isNotificationListenerAccessGranted(listener());
        String raw=Settings.Secure.getString(getContext().getContentResolver(),"enabled_notification_listeners");
        if(raw!=null)for(String entry:raw.split(":"))if(listener().equals(ComponentName.unflattenFromString(entry)))return true;
        return false;
    }
    private static String source(String p){
        switch(p){
            case YTM:return "YouTube Music";
            case "com.google.android.youtube":return "YouTube";
            case "com.spotify.music":return "Spotify";
            case "deezer.android.app":return "Deezer";
            case "com.aspiro.tidal":return "TIDAL";
            case "com.qobuz.music":return "Qobuz";
            case "com.bandcamp.android":return "Bandcamp";
            case "tv.plex.labs.plexamp":return "Plexamp";
            case "com.plexapp.android":return "Plex";
            default:return "";
        }
    }
    private static String field(MediaMetadata m,String key){
        String s=m==null?null:m.getString(key);
        return s==null?"":s.trim().substring(0,Math.min(s.trim().length(),300));
    }
    private static String first(String... values){for(String v:values)if(!v.isEmpty())return v;return "";}
    private static boolean playing(int s){
        return s==PlaybackState.STATE_PLAYING||s==PlaybackState.STATE_BUFFERING||s==PlaybackState.STATE_CONNECTING
            ||s==PlaybackState.STATE_FAST_FORWARDING||s==PlaybackState.STATE_REWINDING
            ||s==PlaybackState.STATE_SKIPPING_TO_NEXT||s==PlaybackState.STATE_SKIPPING_TO_PREVIOUS||s==PlaybackState.STATE_SKIPPING_TO_QUEUE_ITEM;
    }
    // Only bitmaps provided by the media session. Never fetch external artwork URLs.
    private static String cover(MediaMetadata m){
        if(m==null)return "";
        try{
            Bitmap b=m.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART);
            if(b==null)b=m.getBitmap(MediaMetadata.METADATA_KEY_ART);
            if(b==null)b=m.getBitmap(MediaMetadata.METADATA_KEY_DISPLAY_ICON);
            if(b==null||b.isRecycled())return "";
            double scale=Math.min(1.0,128.0/Math.max(b.getWidth(),b.getHeight()));
            Bitmap small=Bitmap.createScaledBitmap(b,Math.max(1,(int)(b.getWidth()*scale)),Math.max(1,(int)(b.getHeight()*scale)),true);
            ByteArrayOutputStream out=new ByteArrayOutputStream();
            small.compress(Bitmap.CompressFormat.JPEG,75,out);
            if(small!=b)small.recycle();
            return "data:image/jpeg;base64,"+Base64.encodeToString(out.toByteArray(),Base64.NO_WRAP);
        }catch(RuntimeException e){return "";}
    }
    @PluginMethod public void setEnabled(PluginCall call){
        boolean on=Boolean.TRUE.equals(call.getBoolean("enabled",false));
        getContext().getSharedPreferences("mss_music_connect",Context.MODE_PRIVATE).edit().putBoolean("enabled",on).apply();
        JSObject r=new JSObject();r.put("enabled",on);call.resolve(r);
    }
    @PluginMethod public void openPermissionSettings(PluginCall call){
        try{getActivity().startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));call.resolve();}
        catch(RuntimeException e){call.reject("Settings unavailable");}
    }
    @PluginMethod public void openYouTubeMusic(PluginCall call){
        String list=call.getString("playlistId","");
        if(!enabled()||list==null||(!list.isEmpty()&&!list.matches("[A-Za-z0-9_-]{1,160}"))){call.reject("Invalid request");return;}
        try{
            Uri uri=list.isEmpty()?Uri.parse("https://music.youtube.com/"):new Uri.Builder().scheme("https").authority("music.youtube.com").path("playlist").appendQueryParameter("list",list).build();
            getActivity().startActivity(new Intent(Intent.ACTION_VIEW,uri).setPackage(YTM));call.resolve();
        }catch(RuntimeException e){call.reject("Official YouTube Music app unavailable");}
    }
    @PluginMethod public void openDeezer(PluginCall call){
        String id=call.getString("playlistId","");
        if(!enabled()||!granted()||id==null||(!id.isEmpty()&&!id.matches("[0-9]{1,20}"))){call.reject("Invalid request");return;}
        try{
            Intent intent=id.isEmpty()?getContext().getPackageManager().getLaunchIntentForPackage("deezer.android.app"):new Intent(Intent.ACTION_VIEW,Uri.parse("https://www.deezer.com/playlist/"+id)).setPackage("deezer.android.app");
            if(intent==null){call.reject("Official Deezer app unavailable");return;}
            getActivity().startActivity(intent);call.resolve();
        }catch(RuntimeException e){call.reject("Official Deezer app unavailable");}
    }
    @PluginMethod public void getSnapshot(PluginCall call){
        JSObject r=new JSObject();boolean on=enabled(),access=granted();
        r.put("enabled",on);r.put("permission",access);
        if(!on||!access){call.resolve(r);return;}
        try{
            MediaSessionManager manager=getContext().getSystemService(MediaSessionManager.class);
            if(manager==null){call.resolve(r);return;}
            MediaController best=null;MediaMetadata meta=null;int rank=0;
            for(MediaController c:manager.getActiveSessions(listener())){
                if(source(c.getPackageName()).isEmpty())continue;
                PlaybackState ps=c.getPlaybackState();if(ps==null)continue;
                int next=playing(ps.getState())?2:ps.getState()==PlaybackState.STATE_PAUSED?1:0;
                if(next<=rank)continue;
                MediaMetadata m=c.getMetadata();
                if(next==1&&first(field(m,MediaMetadata.METADATA_KEY_TITLE),field(m,MediaMetadata.METADATA_KEY_DISPLAY_TITLE)).isEmpty())continue;
                best=c;meta=m;rank=next;if(rank==2)break;
            }
            if(best!=null){
                String name=source(best.getPackageName());
                JSObject t=new JSObject();t.put("source",name);t.put("playing",rank==2);
                t.put("artist",first(field(meta,MediaMetadata.METADATA_KEY_ARTIST),field(meta,MediaMetadata.METADATA_KEY_ALBUM_ARTIST),field(meta,MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE),name));
                t.put("title",first(field(meta,MediaMetadata.METADATA_KEY_TITLE),field(meta,MediaMetadata.METADATA_KEY_DISPLAY_TITLE)));
                String image=cover(meta);if(!image.isEmpty())t.put("albumImage",image);
                r.put("track",t);
            }
        }catch(SecurityException e){r.put("permission",false);}
        catch(RuntimeException e){r.put("unavailable",true);}
        call.resolve(r);
    }
}
