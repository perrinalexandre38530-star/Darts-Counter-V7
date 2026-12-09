package com.multisportsscoring.app;

public final class MatchBridgeFrameTest {
    private static void check(boolean value) { if (!value) throw new AssertionError(); }
    public static void main(String[] args) {
        MatchBridgeFrame f=MatchBridgeFrame.parse("NICO\nTHOMAS\nLegs gagnés : 1 - 0\n161 Remaining 224\nDernière volée 100 | 0\nAverage 65 54\nPrivate notification");
        check(f!=null && f.rows.equals("Legs 1 - 0\nRemaining 161 - 224\nLast visit 100 - 0"));
        check(MatchBridgeFrame.parse("161 224\nLegs 1 - 0") == null);
        check(MatchBridgeFrame.parse("Legs 1 - 0\nLegs 0 - 1\nRemaining 161 224") == null);
        check(MatchBridgeFrame.parse("Legs 1 - 0\nRemaining 1502 224") == null);
        check(MatchBridgeFrame.parse("Legs 1 - 0\nRemaining 161 224\nLast visit 181 0").rows.equals("Legs 1 - 0\nRemaining 161 - 224"));
        check(MatchBridgeFrame.parse("Legs 1 - 0\nRemaining 161 224\nLast visit 100 0\nLast visit 85 0").rows.equals("Legs 1 - 0\nRemaining 161 - 224"));
        check(MatchBridgeFrame.parse("") == null);
        System.out.println("P8C.2 parser: 7 cases OK");
    }
}
