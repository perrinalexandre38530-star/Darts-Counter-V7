// Route-level protection, independent of monetization preferences.
export function isKidsRouteActive(): boolean {
  if (typeof window === "undefined") return false;
  return (window as unknown as { __mscActiveTab?: string }).__mscActiveTab === "kids";
}
