package com.multisportsscoring.app;

import android.net.Uri;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/** Session-scoped relay. Only calibrated scores are transmitted; no image, raw text, name or token persistence. */
final class MatchBridgeAutoRelay {
    private static final long MAX_REVISION=9007199254740990L;
    static long integer(Object value,long min,long max) {
        if(!(value instanceof Number))throw new IllegalArgumentException();
        Number n=(Number)value;long l=n.longValue();if(n.doubleValue()!=l||l<min||l>max)throw new IllegalArgumentException();return l;
    }
    static int[] pair(JSONObject o,String key,int max)throws Exception {
        JSONArray v=o.getJSONArray(key);if(v.length()!=2)throw new IllegalArgumentException();
        return new int[]{(int)integer(v.get(0),0,max),(int)integer(v.get(1),0,max)};
    }
    static String key(String s){return Normalizer.normalize(s,Normalizer.Form.NFC).trim().toLowerCase(Locale.ROOT).replaceAll("\\s+"," ");}
    final String publicId,matchId,token,provider;
    final MatchBridgeCalibration calibration;
    final MatchBridgeAutoScore baseline;
    final int need;
    private long revision;
    private boolean initialized,swapped;
    private MatchBridgeAutoScore last;
    private volatile boolean cancelled;
    private volatile HttpURLConnection connection;
    volatile int published;
    MatchBridgeAutoRelay(String raw,MatchBridgeCalibration calibration)throws Exception {
        if(raw==null||raw.length()>4096||calibration==null)throw new IllegalArgumentException();
        this.calibration=calibration;need=(calibration.bestOf+1)/2;
        JSONObject o=new JSONObject(raw);publicId=o.getString("publicId");matchId=o.getString("matchId");token=o.getString("token");provider=o.getString("provider");
        if(!publicId.matches("tour-public-[0-9a-f-]{36}")||matchId.isEmpty()||matchId.length()>120||matchId.matches("(?s).*[\\x00-\\x1f\\x7f].*")||!token.matches("[0-9a-f]{64}")||!provider.matches("[a-z0-9_]{1,60}"))throw new IllegalArgumentException();
        revision=integer(o.get("expectedRevision"),0,MAX_REVISION);
        JSONObject d=o.getJSONObject("baseline");
        if(!provider.equals(d.getString("provider"))||integer(d.get("bestOf"),1,99)!=calibration.bestOf||integer(d.get("startScore"),101,1501)!=calibration.startScore)throw new IllegalArgumentException();
        int[] l=pair(d,"legs",need),r=pair(d,"remaining",calibration.startScore);baseline=new MatchBridgeAutoScore(l[0],l[1],r[0],r[1]);
        if(!baseline.valid(need,calibration.startScore)||baseline.ended(need))throw new IllegalArgumentException();
    }
    interface Fresh {boolean check();}
    static final class RelayFailure extends Exception {
        final String code;
        RelayFailure(String code){super(code);this.code=code;}
    }
    void cancel(){cancelled=true;HttpURLConnection c=connection;if(c!=null)new Thread(c::disconnect,"mss-auto-live-cancel").start();}
    private void check(Fresh fresh)throws RelayFailure{if(cancelled||!fresh.check())throw new RelayFailure("lost");}
    private JSONObject request(JSONObject request,Fresh fresh)throws Exception {
        check(fresh);HttpURLConnection c=null;
        try{
            byte[] data=request.toString().getBytes(StandardCharsets.UTF_8);if(data.length>4096)throw new IllegalArgumentException();
            Uri target=new Uri.Builder().scheme("https").authority("multisports-scoring.pages.dev").appendPath("api").appendPath("public-competitions").appendPath(publicId).appendPath("match-connect").appendQueryParameter("matchId",matchId).build();
            c=(HttpURLConnection)new URL(target.toString()).openConnection();connection=c;check(fresh);
            c.setInstanceFollowRedirects(false);c.setConnectTimeout(5000);c.setReadTimeout(5000);c.setUseCaches(false);
            c.setRequestMethod("POST");c.setDoOutput(true);c.setRequestProperty("Content-Type","application/json");c.setRequestProperty("Accept","application/json");c.setRequestProperty("x-mss-guest-token",token);
            c.setFixedLengthStreamingMode(data.length);
            check(fresh);try(OutputStream out=c.getOutputStream()){check(fresh);out.write(data);}
            int code=c.getResponseCode();if(code<200||code>=300)throw new RelayFailure(code==401||code==403?"authorization":code==409||code==429?"conflict":"network");
            try(InputStream in=c.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
                byte[] buf=new byte[4096];int n;while((n=in.read(buf))!=-1){if(out.size()+n>65536)throw new IllegalStateException();out.write(buf,0,n);}
                JSONObject reply=new JSONObject(new String(out.toByteArray(),StandardCharsets.UTF_8));
                if(!Boolean.TRUE.equals(reply.opt("ok")))throw new IllegalStateException();return reply;
            }
        }finally{if(c!=null)c.disconnect();connection=null;}
    }
    private JSONObject draft(MatchBridgeAutoScore s)throws Exception {
        MatchBridgeAutoScore aligned=swapped?s.swap():s;
        return new JSONObject().put("provider",provider).put("bestOf",calibration.bestOf).put("startScore",calibration.startScore)
          .put("legs",new JSONArray().put(aligned.la).put(aligned.lb)).put("remaining",s.ended(need)?JSONObject.NULL:new JSONArray().put(aligned.ra).put(aligned.rb))
          .put("lastVisit",new JSONArray().put(JSONObject.NULL).put(JSONObject.NULL)).put("active",JSONObject.NULL);
    }
    private boolean matches(JSONObject entry,MatchBridgeAutoScore score)throws Exception {
        if(entry==null||!provider.equals(entry.opt("provider"))||integer(entry.get("bestOf"),1,99)!=calibration.bestOf||integer(entry.get("startScore"),101,1501)!=calibration.startScore)return false;
        MatchBridgeAutoScore s=swapped?score.swap():score;int[] l=pair(entry,"legs",need);
        if(l[0]!=s.la||l[1]!=s.lb)return false;
        if(s.ended(need))return entry.has("remaining")&&entry.isNull("remaining");
        int[] r=pair(entry,"remaining",calibration.startScore);return r[0]==s.ra&&r[1]==s.rb;
    }
    private void checkState(JSONObject r,long expected)throws Exception {
        if(integer(r.get("revision"),0,MAX_REVISION)!=expected||!r.has("blocked")||(!r.isNull("blocked")&&!Boolean.FALSE.equals(r.get("blocked"))))throw new IllegalStateException();
    }
    /** Called serially off the UI thread, no retry after unknown delivery. */
    String publish(String rows,Fresh fresh)throws Exception {
        MatchBridgeAutoScore next=MatchBridgeAutoScore.read(rows);
        if(!next.valid(need,calibration.startScore)||!next.follows(last,need))return "anomaly";
        if(!initialized){
            if(!next.same(baseline))return "mismatch";
            JSONObject info=request(new JSONObject().put("action","info"),fresh);
            if(!Boolean.TRUE.equals(info.opt("liveEnabled"))||!Boolean.FALSE.equals(info.opt("submitted"))||integer(info.get("bestOf"),1,99)!=calibration.bestOf)throw new IllegalStateException();
            if(!"a".equals(info.opt("side"))&&!"b".equals(info.opt("side")))throw new IllegalStateException();
            JSONArray names=info.getJSONArray("names");if(names.length()!=2||!(names.get(0) instanceof String)||!(names.get(1) instanceof String))throw new IllegalStateException();
            String a=key(names.getString(0)),b=key(names.getString(1)),left=key(calibration.originalNames[0]),right=key(calibration.originalNames[1]);
            if(a.equals(b)||!(a.equals(left)&&b.equals(right)||a.equals(right)&&b.equals(left)))return "mismatch";
            swapped=a.equals(right);boolean providerAllowed=false;JSONArray providers=info.getJSONArray("providers");
            for(int i=0;i<providers.length();i++){JSONArray p=providers.getJSONArray(i);if(provider.equals(p.getString(0)))providerAllowed=true;}
            if(!providerAllowed)throw new IllegalStateException();
            JSONObject state=request(new JSONObject().put("action","live-state"),fresh);checkState(state,revision);
            if(!state.has("entry"))throw new IllegalStateException();
            if(!state.isNull("entry")){
                if(!matches(state.getJSONObject("entry"),baseline))return "mismatch";
                last=baseline;
            }else if(revision!=0)throw new IllegalStateException();
            initialized=true;
        }
        check(fresh);
        if(next.same(last))return "published";
        JSONObject reply=request(new JSONObject().put("action","live-publish").put("expectedRevision",revision).put("draft",draft(next)),fresh);
        checkState(reply,revision+1);
        if(!matches(reply.getJSONObject("entry"),next))throw new IllegalStateException();
        revision++;last=next;published++;
        return next.ended(need)?"finished":"published";
    }
    boolean isDuplicate(String rows){return initialized&&MatchBridgeAutoScore.read(rows).same(last);}
}
