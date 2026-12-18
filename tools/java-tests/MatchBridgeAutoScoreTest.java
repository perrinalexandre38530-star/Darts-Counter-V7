package com.multisportsscoring.app;
public class MatchBridgeAutoScoreTest {
 static int count=0;
 static void check(boolean b){count++;if(!b)throw new AssertionError("case "+count);}
 static MatchBridgeAutoScore score(int a,int b,int c,int d){return MatchBridgeAutoScore.read("Legs "+a+" - "+b+"\nRemaining "+c+" - "+d);}
 public static void main(String[] args){
  MatchBridgeAutoScore start=score(1,0,161,224);
  check(start.valid(3,501));check(start.same(score(1,0,161,224)));check(!start.same(score(1,0,160,224)));
  check(start.swap().same(score(0,1,224,161)));
  check(score(1,0,100,224).follows(start,3));check(!score(1,0,200,224).follows(start,3));
  check(!score(1,0,161,1).follows(start,3));check(score(2,0,501,501).follows(start,3));
  check(!score(0,0,161,224).follows(start,3));check(!score(2,1,501,501).follows(start,3));
  check(!score(3,0,0,224).follows(start,3));check(!score(1,0,0,224).valid(3,501));
  check(!score(1,0,502,224).valid(3,501));check(!score(3,3,0,0).valid(3,501));
  MatchBridgeAutoScore finish=score(3,0,0,180);
  check(finish.valid(3,501));check(finish.ended(3));check(finish.follows(score(2,0,40,180),3));
  check(!score(2,0,501,501).follows(finish,3));check(finish.follows(finish,3));
  try{MatchBridgeAutoScore.read("Legs 1 - 0\nRemaining 161 - 224\nnoise");throw new AssertionError();}catch(IllegalArgumentException expected){count++;}
  System.out.println("P8C.4 native score: "+count+" checks OK");
 }
}
