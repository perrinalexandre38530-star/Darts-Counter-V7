package com.multisportsscoring.app;
import java.util.ArrayList;
import java.util.List;
public class MatchBridgeCalibrationTest {
 static void check(boolean b){if(!b)throw new AssertionError();}
 static List<MatchBridgeCalibration.Line> lines(String... values){
  List<MatchBridgeCalibration.Line> result=new ArrayList<>();
  for(int i=0;i<values.length;i++)result.add(new MatchBridgeCalibration.Line(values[i],i*150+10,20,i*150+80,40));
  return result;
 }
 public static void main(String[] args){
  int[][] z=new int[6][4];for(int i=0;i<6;i++)z[i]=new int[]{i*1500,100,i*1500+1000,1000};
  MatchBridgeCalibration c=new MatchBridgeCalibration(1000,500,5,501,new String[]{"Nico","Thomas"},z);
  List<MatchBridgeCalibration.Line> valid=lines("NICO","Thomas","161","224","1","0");
  MatchBridgeFrame f=c.parse(valid,1000,500);check(f!=null&&f.rows.equals("Legs 1 - 0\nRemaining 161 - 224"));
  check(c.parse(valid,500,1000)==null);
  check(c.parse(lines("Thomas","Nico","161","224","1","0"),1000,500)==null);
  check(c.parse(lines("Nico","Thomas","502","224","1","0"),1000,500)==null);
  check(c.parse(lines("Nico","Thomas","0","224","1","0"),1000,500)==null);
  check(c.parse(lines("Nico","Thomas","16.1","224","1","0"),1000,500)==null);
  valid.add(new MatchBridgeCalibration.Line("99",310,25,350,35));check(c.parse(valid,1000,500)==null);
  check(c.acceptsTransition(f.rows,"Legs 1 - 0\nRemaining 100 - 224"));
  check(!c.acceptsTransition(f.rows,"Legs 1 - 0\nRemaining 200 - 224"));
  check(c.acceptsTransition(f.rows,"Legs 2 - 0\nRemaining 501 - 501"));
  check(!c.acceptsTransition(f.rows,"Legs 3 - 0\nRemaining 0 - 1"));
  check(!c.acceptsTransition(f.rows,"Legs 0 - 0\nRemaining 100 - 224"));
  System.out.println("P8C.3B Java: 12 checks OK");
 }
}
