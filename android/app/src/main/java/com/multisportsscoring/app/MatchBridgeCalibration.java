package com.multisportsscoring.app;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Session-only, fail-closed extraction from six non-overlapping regions. */
final class MatchBridgeCalibration {
    static final String[] KEYS={"nameA","nameB","remainingA","remainingB","legsA","legsB"};
    final int width,height,bestOf,startScore;
    final String[] names,originalNames;
    final int[][] zones;
    static final class Line {
        final String text; final int l,t,r,b;
        Line(String text,int l,int t,int r,int b){this.text=text;this.l=l;this.t=t;this.r=r;this.b=b;}
    }
    static String key(String s){return Normalizer.normalize(s,Normalizer.Form.NFD).replaceAll("\\p{M}","").trim().toLowerCase(Locale.ROOT).replaceAll("\\s+"," ");}
    MatchBridgeCalibration(int width,int height,int bestOf,int startScore,String[] names,int[][] zones){
        if(width<1||width>20000||height<1||height>20000||bestOf<1||bestOf>99||bestOf%2!=1||startScore<101||startScore>1501||names.length!=2||zones.length!=6)throw new IllegalArgumentException();
        this.width=width;this.height=height;this.bestOf=bestOf;this.startScore=startScore;
        this.originalNames=names.clone();
        this.names=new String[]{key(names[0]),key(names[1])};
        if(this.names[0].isEmpty()||this.names[1].isEmpty()||names[0].length()>120||names[1].length()>120||this.names[0].equals(this.names[1]))throw new IllegalArgumentException();
        this.zones=new int[6][];
        for(int i=0;i<6;i++){
            int[] z=zones[i];if(z.length!=4||z[0]<0||z[1]<0||z[2]>10000||z[3]>10000||z[2]-z[0]<100||z[3]-z[1]<100)throw new IllegalArgumentException();
            this.zones[i]=z.clone();
            for(int j=0;j<i;j++){int[] a=this.zones[j];if(Math.min(a[2],z[2])>Math.max(a[0],z[0])&&Math.min(a[3],z[3])>Math.max(a[1],z[1]))throw new IllegalArgumentException();}
        }
    }
    boolean sameAspect(int w,int h){return w>0&&h>0&&Math.abs((double)w*height/((double)h*width)-1.0)<=0.025;}
    private String read(int i,List<Line> lines,int w,int h){
        int[] z=zones[i];List<String> matches=new ArrayList<>();
        for(Line line:lines){
            if(line.r<=line.l||line.b<=line.t)continue;
            double l=line.l*10000.0/w,t=line.t*10000.0/h,r=line.r*10000.0/w,b=line.b*10000.0/h;
            if(Math.min(r,z[2])<=Math.max(l,z[0])||Math.min(b,z[3])<=Math.max(t,z[1]))continue;
            // Reject cropped or mixed OCR lines rather than guessing which token belongs here.
            if(l<z[0]||t<z[1]||r>z[2]||b>z[3])return null;
            if(!line.text.trim().isEmpty())matches.add(line.text.trim());
        }
        return matches.size()==1?matches.get(0):null;
    }
    private static int number(String s,int max){if(s==null||!s.matches("[0-9]{1,4}"))return -1;int n=Integer.parseInt(s);return n<=max?n:-1;}
    MatchBridgeFrame parse(List<Line> lines,int w,int h){
        if(!sameAspect(w,h))return null;
        for(int i=0;i<2;i++){String name=read(i,lines,w,h);if(name==null||!key(name).equals(names[i]))return null;}
        int need=(bestOf+1)/2;
        int a=number(read(2,lines,w,h),startScore),b=number(read(3,lines,w,h),startScore),la=number(read(4,lines,w,h),need),lb=number(read(5,lines,w,h),need);
        if(a<0||b<0||la<0||lb<0||(la==need&&lb==need)||((la<need&&lb<need)&&(a==0||b==0)))return null;
        return MatchBridgeFrame.parse("Legs "+la+" - "+lb+"\nRemaining "+a+" - "+b);
    }
    /** Conservative guard between stable reads; corrections require a new session. */
    boolean acceptsTransition(String before,String after){
        if(before==null)return true;
        int[] a=values(before),b=values(after);if(a==null||b==null)return false;
        int need=(bestOf+1)/2;
        if(a[0]==need||a[1]==need)return before.equals(after);
        int da=b[0]-a[0],db=b[1]-a[1];
        if(da<0||db<0||da+db>1)return false;
        return da+db==1||(b[2]<=a[2]&&b[3]<=a[3]);
    }
    private static int[] values(String rows){
        java.util.regex.Matcher m=java.util.regex.Pattern.compile("^Legs ([0-9]+) - ([0-9]+)\\nRemaining ([0-9]+) - ([0-9]+)$").matcher(rows);
        if(!m.matches())return null;
        return new int[]{Integer.parseInt(m.group(1)),Integer.parseInt(m.group(2)),Integer.parseInt(m.group(3)),Integer.parseInt(m.group(4))};
    }

}
