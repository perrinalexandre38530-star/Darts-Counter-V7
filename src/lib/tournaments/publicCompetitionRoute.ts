/**
 * Standalone visitor route for public competition QR links.
 * This route must be recognized before account/profile boot redirects.
 * A tour-public ID is a read-only publication, never an invitation to sign in.
 */
export function getPublicCompetitionIdFromHash(hash: string): string {
  const match = String(hash || "").match(/^#\/competition\/(tour-public-[A-Za-z0-9_-]+)(?:[?#].*)?$/);
  return match ? match[1] : "";
}

export function isPublicCompetitionHash(hash: string): boolean {
  return Boolean(getPublicCompetitionIdFromHash(hash));
}
