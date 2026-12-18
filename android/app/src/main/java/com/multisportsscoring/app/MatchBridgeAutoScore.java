package com.multisportsscoring.app;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Only complete calibrated rows, independent from Android and transport. */
final class MatchBridgeAutoScore {
    static final Pattern ROWS=Pattern.compile("^Legs ([0-9]{1,2}) - ([0-9]{1,2})\\nRemaining ([0-9]{1,4}) - ([0-9]{1,4})$");
    final int la,lb,ra,rb;
    MatchBridgeAutoScore(int la,int lb,int ra,int rb){this.la=la;this.lb=lb;this.ra=ra;this.rb=rb;}
    static MatchBridgeAutoScore read(String rows){Matcher m=ROWS.matcher(rows);if(!m.matches())throw new IllegalArgumentException();return new MatchBridgeAutoScore(Integer.parseInt(m.group(1)),Integer.parseInt(m.group(2)),Integer.parseInt(m.group(3)),Integer.parseInt(m.group(4)));}
    boolean ended(int need){return la==need||lb==need;}
    boolean valid(int need,int start){return la>=0&&lb>=0&&la<=need&&lb<=need&&!(la==need&&lb==need)&&ra>=0&&rb>=0&&ra<=start&&rb<=start&&(ended(need)||(ra>0&&rb>0));}
    boolean same(MatchBridgeAutoScore o){return o!=null&&la==o.la&&lb==o.lb&&ra==o.ra&&rb==o.rb;}
    MatchBridgeAutoScore swap(){return new MatchBridgeAutoScore(lb,la,rb,ra);}
    boolean follows(MatchBridgeAutoScore old,int need){if(old==null)return true;if(old.ended(need))return same(old);int a=la-old.la,b=lb-old.lb;return a>=0&&b>=0&&a+b<=1&&(a+b==1||(ra<=old.ra&&rb<=old.rb&&old.ra-ra<=180&&old.rb-rb<=180));}
}
