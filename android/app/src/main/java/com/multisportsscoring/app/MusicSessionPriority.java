package com.multisportsscoring.app;

/** Platform-neutral tie-breaking for media sessions (no permissions or Android dependencies). */
final class MusicSessionPriority {
    private MusicSessionPriority() {}
    static boolean prefer(int nextRank, String nextId, int bestRank, String bestId, String preferredId) {
        if (nextRank <= 0) return false;
        if (nextRank != bestRank) return nextRank > bestRank;
        return preferredId != null && !preferredId.isEmpty()
            && preferredId.equals(nextId) && !preferredId.equals(bestId);
    }
    static boolean preferStable(int nextRank, String nextId, int bestRank, String bestId, String preferredId, String previousId) {
        if (nextRank <= 0) return false;
        if (nextRank != bestRank) return nextRank > bestRank;
        if (bestId == null) return true;
        if (nextId.equals(bestId)) return false;
        if (preferredId != null && !preferredId.isEmpty()) {
            if (preferredId.equals(nextId)) return true;
            if (preferredId.equals(bestId)) return false;
        }
        if (previousId != null && !previousId.isEmpty()) {
            if (previousId.equals(nextId)) return true;
            if (previousId.equals(bestId)) return false;
        }
        return nextId.compareTo(bestId) < 0;
    }
}
