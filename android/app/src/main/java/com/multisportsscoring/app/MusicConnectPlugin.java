package com.multisportsscoring.app;
import android.app.NotificationManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.SystemClock;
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
import java.util.LinkedHashMap;
import java.util.Map;
import com.getcapacitor.JSArray;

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
    private String source(String p){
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
            default:
                try {
                    PackageManager pm=getContext().getPackageManager();
                    CharSequence label=pm.getApplicationLabel(pm.getApplicationInfo(p,0));
                    if(label!=null&&!label.toString().trim().isEmpty())return label.toString().trim();
                }catch(PackageManager.NameNotFoundException|RuntimeException ignored){}
                return p;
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
    private static long actionFlag(String action){
        switch(action){
            case "play":return PlaybackState.ACTION_PLAY;
            case "pause":return PlaybackState.ACTION_PAUSE;
            case "previous":return PlaybackState.ACTION_SKIP_TO_PREVIOUS;
            case "next":return PlaybackState.ACTION_SKIP_TO_NEXT;
            case "stop":return PlaybackState.ACTION_STOP;
            default:return 0;
        }
    }
    private static JSArray actions(PlaybackState state){
        JSArray result=new JSArray();
        if(state!=null)for(String action:new String[]{"play","pause","previous","next","stop"})
            if((state.getActions()&actionFlag(action))!=0)result.put(action);
        return result;
    }
    @PluginMethod public void control(PluginCall call){
        String id=call.getString("sourceId", ""), action=call.getString("action", "");
        if(!enabled()||!granted()||id==null||id.isEmpty()||id.length()>256||id.equals(getContext().getPackageName())||action==null||actionFlag(action)==0){call.reject("Music command denied");return;}
        try{
            MediaSessionManager manager=getContext().getSystemService(MediaSessionManager.class);
            if(manager==null){call.reject("Music session unavailable");return;}
            MediaController target=null;
            for(MediaController c:manager.getActiveSessions(listener())){
                if(!id.equals(c.getPackageName()))continue;
                if(target!=null){call.reject("Ambiguous music session");return;}
                target=c;
            }
            PlaybackState state=target==null?null:target.getPlaybackState();
            if(state==null||(!playing(state.getState())&&state.getState()!=PlaybackState.STATE_PAUSED)||
                (state.getActions()&actionFlag(action))==0||!enabled()||!granted()){
                call.reject("Music command unavailable");return;
            }
            MediaController.TransportControls controls=target.getTransportControls();
            switch(action){
                case "play":controls.play();break;
                case "pause":controls.pause();break;
                case "previous":controls.skipToPrevious();break;
                case "next":controls.skipToNext();break;
                case "stop":controls.stop();break;
                default:call.reject("Music command denied");return;
            }
            // Android dispatch is asynchronous; the next snapshot confirms the state.
            call.resolve();
        }catch(RuntimeException e){call.reject("Music command unavailable");}
    }
    @PluginMethod public void getSnapshot(PluginCall call){
        JSObject r=new JSObject();boolean on=enabled(),access=granted();
        r.put("enabled",on);r.put("permission",access);
        if(!on||!access){call.resolve(r);return;}
        try{
            MediaSessionManager manager=getContext().getSystemService(MediaSessionManager.class);
            if(manager==null){r.put("unavailable",true);call.resolve(r);return;}
            String preferred=call.getString("preferredSourceId", "");
            if(preferred==null||preferred.length()>256)preferred="";
            String previousId=call.getString("previousSourceId", "");
            if(previousId==null||previousId.length()>256)previousId="";
            MediaController best=null;MediaMetadata meta=null;PlaybackState bestState=null;int rank=0;
            Map<String,Integer> ranks=new LinkedHashMap<>(),counts=new LinkedHashMap<>();
            for(MediaController c:manager.getActiveSessions(listener())){
                try{
                    String id=c.getPackageName();
                    if(getContext().getPackageName().equals(c.getPackageName()))continue;
                    counts.put(id,counts.getOrDefault(id,0)+1);
                    PlaybackState ps=c.getPlaybackState();if(ps==null)continue;
                    // Playing beats buffering/transition, then paused. User preference only breaks ties.
                    int next=ps.getState()==PlaybackState.STATE_PLAYING?3:playing(ps.getState())?2:ps.getState()==PlaybackState.STATE_PAUSED?1:0;
                    if(next==0)continue;
                    MediaMetadata m=c.getMetadata();
                    if(next==1&&first(field(m,MediaMetadata.METADATA_KEY_TITLE),field(m,MediaMetadata.METADATA_KEY_DISPLAY_TITLE)).isEmpty())continue;
                    Integer previous=ranks.get(id);
                    if(previous==null||next>previous)ranks.put(id,next);
                    if(MusicSessionPriority.preferStable(next,id,rank,best==null?null:best.getPackageName(),preferred,previousId)){
                        best=c;meta=m;bestState=ps;rank=next;
                    }
                }catch(SecurityException e){throw e;}
                catch(RuntimeException ignored){/* Session may close between enumeration and lookup. */}
            }
            JSArray sources=new JSArray();
            for(Map.Entry<String,Integer> entry:ranks.entrySet()){
                JSObject item=new JSObject();item.put("id",entry.getKey());item.put("name",source(entry.getKey()));
                item.put("playing",entry.getValue()>=2);sources.put(item);
            }
            r.put("sources",sources);
            if(best!=null){
                String name=source(best.getPackageName());
                JSObject t=new JSObject();t.put("source",name);t.put("sourceId",best.getPackageName());t.put("playing",rank>=2);
                t.put("artist",first(field(meta,MediaMetadata.METADATA_KEY_ARTIST),field(meta,MediaMetadata.METADATA_KEY_ALBUM_ARTIST),field(meta,MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE)));
                t.put("title",first(field(meta,MediaMetadata.METADATA_KEY_TITLE),field(meta,MediaMetadata.METADATA_KEY_DISPLAY_TITLE)));
                t.put("album",field(meta,MediaMetadata.METADATA_KEY_ALBUM));
                long duration=meta==null?0:meta.getLong(MediaMetadata.METADATA_KEY_DURATION);
                if(duration>0)t.put("duration",duration/1000.0);
                PlaybackState state=bestState;
                t.put("actions",counts.getOrDefault(best.getPackageName(),0)==1?actions(state):new JSArray());
                if(state!=null&&state.getPosition()>=0){
                    double position=state.getPosition();
                    if(state.getState()==PlaybackState.STATE_PLAYING&&state.getLastPositionUpdateTime()>0){
                        position+=Math.max(0,SystemClock.elapsedRealtime()-state.getLastPositionUpdateTime())*state.getPlaybackSpeed();
                    }
                    if(!Double.isNaN(position)&&!Double.isInfinite(position))t.put("position",Math.max(0,duration>0?Math.min(duration,position):position)/1000.0);
                }
                String image=cover(meta);if(!image.isEmpty())t.put("albumImage",image);
                r.put("track",t);
            }
        }catch(SecurityException e){r.put("permission",false);}
        catch(RuntimeException e){r.put("unavailable",true);}
        call.resolve(r);
    }
}
