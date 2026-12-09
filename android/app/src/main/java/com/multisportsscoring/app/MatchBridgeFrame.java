package com.multisportsscoring.app;

import java.text.Normalizer;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Only complete, explicitly labelled score rows. Never retains OCR text or names. */
final class MatchBridgeFrame {
    final String rows;
    private MatchBridgeFrame(String rows) { this.rows = rows; }
    private static String pair(String[] lines, String label, int max) {
        Pattern p = Pattern.compile("^(?:" + label + "\\s*[:=]?\\s*(\\d{1,4})\\s*(?:[|–—/:;-]|\\s)\\s*(\\d{1,4})|(\\d{1,4})\\s+" + label + "\\s+(\\d{1,4}))$");
        String value = null;
        for (String line : lines) {
            Matcher m = p.matcher(line.trim());
            if (!m.matches()) continue;
            int a = Integer.parseInt(m.group(1) != null ? m.group(1) : m.group(3));
            int b = Integer.parseInt(m.group(2) != null ? m.group(2) : m.group(4));
            if (a > max || b > max) return null;
            String next = a + " - " + b;
            if (value != null && !value.equals(next)) return null;
            value = next;
        }
        return value;
    }
    static MatchBridgeFrame parse(String text) {
        String[] lines = Normalizer.normalize(text, Normalizer.Form.NFD).replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT).split("\\r?\\n");
        String legs = pair(lines,"(?:legs(?: gagnes| won)?|manches gagnees)",99);
        String remaining = pair(lines,"(?:scores? restants?|remaining(?: score)?|points restants)",1501);
        if (legs == null || remaining == null) return null;
        // Do not infer the final result or active player from a disappearing score.
        String visits = pair(lines,"(?:dernieres? volees?|last visits?|last throw)",180);
        return new MatchBridgeFrame("Legs " + legs + "\nRemaining " + remaining + (visits == null ? "" : "\nLast visit " + visits));
    }
}
