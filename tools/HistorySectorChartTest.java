package com.multisportsscoring.app;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
/** Standalone JDK regression test. No Android or MLKit dependency. */
public class HistorySectorChartTest {
 static void check(boolean ok,String msg){if(!ok)throw new AssertionError(msg);}
 static void rect(int[] p,int w,int x0,int y0,int x1,int y1,int color){for(int y=y0;y<y1;y++)for(int x=x0;x<x1;x++)p[y*w+x]=color;}
 public static void main(String[] args){
  int w=900,h=460;int[] p=new int[w*h];Arrays.fill(p,0xff2c2c2e);int baseline=410,top=74,max=6;List<SectorChartMath.Token> t=new ArrayList<>();
  int[] counts={0,1,0,2,0,0,3,0,0,1,0,6};for(int i=0;i<counts.length;i++){int cx=40+68*i;t.add(new SectorChartMath.Token("T"+(i+1),cx-15,426,cx+15,448));if(counts[i]>0)rect(p,w,cx-27,baseline-counts[i]*56,cx+27,baseline,0xff51ac59);}
  int[] ticks={6,4,3,1,0};for(int i=0;i<ticks.length;i++){int y=top+84*i;t.add(new SectorChartMath.Token(String.valueOf(ticks[i]),870,y-10,888,y+10));}
  SectorChartMath.Reading r=SectorChartMath.read(w,h,p,t);check(r!=null,"chart recognized");check(r.hits.get("T2")==1&&r.hits.get("T4")==2&&r.hits.get("T7")==3&&r.hits.get("T12")==6,"integer bar heights");check(r.hits.get("T1")==0&&!r.hits.containsKey("T20"),"visible zero differs from unseen");
  int fw=940,fh=800;int[] full=new int[fw*fh];Arrays.fill(full,0xff000000);for(int y=0;y<h;y++)System.arraycopy(p,y*w,full,(y+120)*fw+20,w);SectorChartMath.Box box=SectorChartMath.findChart(fw,fh,full,new SectorChartMath.Box(0,90,fw,620));check(box!=null&&box.top==120&&box.bottom==580,"full chart band");check(SectorChartMath.findChart(fw,fh,full,new SectorChartMath.Box(0,90,fw,500))==null,"clipped chart must not be read");
  List<SectorChartMath.Token> missing=new ArrayList<>(t);missing.remove(missing.size()-1);check(SectorChartMath.read(w,h,p,missing)==null,"unreadable baseline rejected");
  int[] bad=p.clone();rect(bad,w,140,130,250,350,0xffbb3355);check(SectorChartMath.read(w,h,bad,t)==null,"unknown series color rejected");
  System.out.println("SectorChartMath: calibrated integer bars, visible zeros, unknown sectors, clipping and color/axis rejection OK.");
 }
}
