package com.multisportsscoring.app;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Pure, conservative reading of GameLikeApps' dark/green bar chart. No OCR engine here. */
final class SectorChartMath {
    static final class Box {
        final int left,top,right,bottom;
        Box(int l,int t,int r,int b){left=l;top=t;right=r;bottom=b;}
        int width(){return right-left;} int height(){return bottom-top;}
    }
    static final class Token {
        final String text; final Box box;
        Token(String t,int l,int top,int r,int b){text=t;box=new Box(l,top,r,b);}
        double x(){return (box.left+box.right)/2.0;} double y(){return (box.top+box.bottom)/2.0;}
    }
    static final class Reading {
        final Map<String,Integer> hits; final String fingerprint; final double plotTop,baseline;
        Reading(Map<String,Integer> h,String f,double t,double b){hits=h;fingerprint=f;plotTop=t;baseline=b;}
    }
    private static int r(int p){return (p>>>16)&255;} private static int g(int p){return (p>>>8)&255;} private static int b(int p){return p&255;}
    private static boolean green(int p){return g(p)>=75&&g(p)-r(p)>=24&&g(p)-b(p)>=20;}
    private static boolean gray(int p){int hi=Math.max(r(p),Math.max(g(p),b(p))),lo=Math.min(r(p),Math.min(g(p),b(p)));return lo>=24&&hi-lo<=22;}
    private static boolean otherColor(int p){int hi=Math.max(r(p),Math.max(g(p),b(p))),lo=Math.min(r(p),Math.min(g(p),b(p)));return hi>=75&&hi-lo>=32&&!green(p);}
    private static boolean background(int p){return gray(p)||green(p);}
    /** Locate an entire dark chart band strictly below a verified player heading. */
    static Box findChart(int w,int h,int[] pixels,Box region){
        if(w<=0||h<=0||pixels.length!=w*h||region.width()<160)return null;
        int l=Math.max(0,region.left),r=Math.min(w,region.right),t=Math.max(0,region.top),b=Math.min(h,region.bottom);
        int width=r-l;if(width<160||b-t<width*.37)return null;
        int start=-1,end=-1,run=-1,last=-1;int margin=Math.max(3,width/100),gap=Math.max(2,width/160);
        for(int y=t;y<b;y++){
            int good=0,n=0;for(int x=l+width/12;x<r-width/12;x+=Math.max(1,width/100)){n++;if(background(pixels[y*w+x]))good++;}
            if(n>0&&good>=n*.72){if(run<0)run=y;last=y;}
            else if(run>=0&&y-last>gap){if(last-run>(end-start)){start=run;end=last+1;}run=-1;}
        }
        if(run>=0&&last-run>(end-start)){start=run;end=last+1;}
        if(start<0||start-t>width*.15||end-start<width*.38||end-start>width*.68||end>=b-margin)return null;
        // A clipped chart at the top or bottom is not suitable. A visible heading must precede it.
        int left=-1,right=-1;for(int x=l;x<r;x++){int good=0,n=0;for(int y=start+margin;y<end-margin;y+=Math.max(1,(end-start)/45)){n++;if(background(pixels[y*w+x]))good++;}if(n>0&&good>=n*.7){if(left<0)left=x;right=x+1;}}
        if(left<0||right-left<width*.78)return null;
        return new Box(left,start,right,end);
    }
    static String sector(String raw){
        if(raw==null)return null;String s=raw.trim().toUpperCase(Locale.ROOT);
        if(s.equals("0")||s.equals("25")||s.equals("50"))return s;
        if(s.matches("(?:[SDT])?(?:[1-9]|1[0-9]|20)"))return Character.isDigit(s.charAt(0))?"S"+s:s;
        return null;
    }
    private static Integer axis(String raw){try{if(!raw.matches("[0-9]{1,5}"))return null;return Integer.valueOf(raw);}catch(Exception e){return null;}}
    private static int family(String s){return s.equals("0")?0:s.startsWith("S")?1:s.startsWith("D")?2:s.startsWith("T")?3:4;}
    private static int ordinal(String s){return family(s)==0?0:family(s)==4?Integer.parseInt(s):Integer.parseInt(s.substring(1));}
    private static double median(List<Double> a){Collections.sort(a);return a.get(a.size()/2);}
    /** Read only fully visible, unambiguous slots. Axis labels must calibrate a linear integer scale. */
    static Reading read(int w,int h,int[] pixels,List<Token> tokens){
        if(w<160||h<80||pixels.length!=w*h)return null;
        List<Token> ys=new ArrayList<>(),xs=new ArrayList<>();
        for(Token t:tokens){if(t.box.left<0||t.box.top<0||t.box.right>w||t.box.bottom>h)continue;String value=t.text.trim();
            if(t.x()>w*.94&&t.y()>h*.06&&t.y()<h*.94&&axis(value)!=null)ys.add(t);
            else if(t.x()<w*.94&&t.y()>h*.78&&sector(value)!=null)xs.add(t);
        }
        ys.sort(Comparator.comparingDouble(Token::y));xs.sort(Comparator.comparingDouble(Token::x));
        if(ys.size()<3||xs.size()<4)return null;
        Token first=ys.get(0),last=ys.get(ys.size()-1);int max=axis(first.text.trim());
        double top=first.y(),base=last.y(),span=base-top,axisX=ys.stream().mapToDouble(Token::x).min().orElse(w);
        if(max<=0||axis(last.text.trim())!=0||span<h*.48||top>h*.30||base<h*.72||base>h*.94||span/max<7)return null;
        int previous=max;for(Token y:ys){int v=axis(y.text.trim());double expected=(base-y.y())/span*max;if(v>previous||Math.abs(v-expected)>.99)return null;previous=v;}
        // Label pitch inferred from a run of sequential labels of the same family. No inferred labels.
        List<Double> pitches=new ArrayList<>();
        for(int i=1;i<xs.size();i++){String a=sector(xs.get(i-1).text),c=sector(xs.get(i).text);if(a.equals(c))return null;int fa=family(a),fc=family(c);if(fa==fc&&fa>=1&&fa<=3){int diff=ordinal(c)-ordinal(a);if(diff<=0)return null;double p=(xs.get(i).x()-xs.get(i-1).x())/diff;if(p<w*.025||p>w*.22)return null;pitches.add(p);}}
        if(pitches.size()<3)return null;double pitch=median(pitches);for(double p:pitches)if(Math.abs(p/pitch-1)>.22)return null;
        // Plot color must be compatible with the observed green series. Reject unfamiliar series rather than treating as zeros.
        int unknown=0,all=0;for(int y=Math.max(0,(int)top);y<Math.min(h,(int)base);y+=3)for(int x=0;x<Math.min(w,(int)(axisX-pitch*.2));x+=3){all++;if(otherColor(pixels[y*w+x]))unknown++;}if(all==0||unknown>all*.008)return null;
        Map<String,Integer> hits=new LinkedHashMap<>();StringBuilder fp=new StringBuilder();
        int startY=Math.max(0,(int)Math.ceil(top)-2),endY=Math.min(h-1,(int)Math.round(base)+2),tol=Math.max(3,(int)Math.ceil(span*.016));
        for(Token t:xs){String key=sector(t.text);fp.append(key).append('@').append(Math.round(t.x()/pitch*4)).append(';');
            // Reject cropped edge bars and duplicate / misplaced labels.
            if(t.x()<pitch*.48||t.x()+pitch*.48>axisX-pitch*.18||Math.abs(t.y()-base)>h*.15||t.y()<=base)continue;
            int cx=(int)Math.round(t.x()),half=Math.max(2,(int)(pitch*.28));
            int lo=Math.max(0,cx-half),hi=Math.min(w-1,cx+half);int bottom=-1,barTop=-1;
            boolean anyGreen=false;for(int y=endY;y>=startY;y--){int count=0;for(int x=lo;x<=hi;x++)if(green(pixels[y*w+x]))count++;if(count>0)anyGreen=true;if(count>=(hi-lo+1)*.58){if(bottom<0)bottom=y;barTop=y;}}
            if(bottom<0){if(!anyGreen)hits.put(key,0);continue;}
            if(Math.abs(base-bottom)>tol||barTop<top-tol)continue;
            // Require a continuous bar, not a cursor/legend or isolated artifact.
            int holes=0;for(int y=barTop;y<=bottom;y++){int count=0;for(int x=lo;x<=hi;x++)if(green(pixels[y*w+x]))count++;if(count<(hi-lo+1)*.58)holes++;}
            if(holes>Math.max(2,(bottom-barTop+1)*.06))continue;
            double raw=(base-barTop)/span*max;int value=(int)Math.round(raw);
            if(value<1||value>max||Math.abs(raw-value)>.20)continue;hits.put(key,value);
        }
        if(hits.isEmpty())return null;
        // Stable fingerprint for stopping horizontal panning at the edges; independent of OCR ordering.
        long hash=1469598103934665603L;for(int y=0;y<h;y+=Math.max(1,h/90))for(int x=0;x<w;x+=Math.max(1,w/120)){int p=pixels[y*w+x];hash=(hash^((r(p)>>4)<<8|(g(p)>>4)<<4|(b(p)>>4)))*1099511628211L;}
        return new Reading(hits,Long.toHexString(hash),top,base);
    }
}
