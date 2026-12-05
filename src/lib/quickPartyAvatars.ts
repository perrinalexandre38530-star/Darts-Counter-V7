/** Presentation hints only: unknown or ambiguous names use a neutral medallion. */
const FALLBACK_SESSION_SEED = `${Date.now()}-${Math.random()}`;
const male = new Set(`alexandre alain antoine arnaud bastien benjamin bernard bruno cedric charles christian christophe clement daniel david denis didier edouard emmanuel eric fabien fabrice florian francois frederic gabriel gael gerard gregory guillaume gilles henri hugo jacques jean jeremy jeremie jerome joel jonathan jose julien kevin laurent leo leon lionel loic louis luc lucas ludovic marc marcel martin mathieu matthieu maxime michael michel mickael nicolas nico noah olivier pascal patrick paul philippe pierre quentin raphael remi renaud richard robert romain samuel sebastien simon stephane sylvain theo thierry thomas timothee tristan victor vincent william yann yves john james jack peter robert mark george michael andrew daniel`.split(/\s+/));
const female = new Set(`adele agathe agnes alice aline amelie ana anais anne annie audrey aurelie beatrice caroline catherine celine charlotte chloe claire clarisse coralie delphine diane elise elodie emilie emma estelle eva fabienne florence francoise gabrielle giada helene ines isabelle jade jeanne jessica julie juliette karine laura laure laurence lea lena leslie liliane lili lisa louise lucie manon margaux marie marine marion mathilde melanie melissa monique morgane nadine nathalie nicole noemie oceane pascale patricia pauline sabine sandrine sarah sophie stephanie suzanne sylvie valerie vanessa veronique victoria virginie yvette zoe mary elizabeth jennifer emily jessica olivia sophia hannah grace`.split(/\s+/));
export function quickPartyPortraitStyle(name = ""): "male" | "female" | "neutral" {
  const first = name.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[-\s]+/)[0];
  if (male.has(first) && !female.has(first)) return "male";
  if (female.has(first) && !male.has(first)) return "female";
  return "neutral";
}
function hash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) h = Math.imul(h ^ input.charCodeAt(i), 16777619);
  return h >>> 0;
}
/** Self-contained artwork: no missing gallery URL, stable within a session. */
export function quickPartyAvatar(playerIndex: number, sessionId = FALLBACK_SESSION_SEED, name = ""): string {
  const index = Number.isFinite(playerIndex) ? Math.max(0, Math.floor(playerIndex)) : 0;
  const style = quickPartyPortraitStyle(name);
  const h = hash(String(sessionId || FALLBACK_SESSION_SEED));
  const hue = (h % 360 + index * 137.508) % 360;
  const skin = ["#e8b78e", "#b87e58", "#f0c9a9", "#85543d"][((h >>> 8) + index) % 4];
  const hair = ["#332520", "#6e4630", "#b18045", "#23252e"][((h >>> 16) + index) % 4];
  const initials = (name.trim().split(/\s+/).slice(0, 2).map(s => Array.from(s)[0] || "").join("").toUpperCase() || `J${index + 1}`).replace(/[^\p{L}\p{N}]/gu, "");
  const portrait = style === "neutral"
    ? `<circle cx="64" cy="64" r="36" fill="hsl(${hue},35%,25%)"/><text x="64" y="76" text-anchor="middle" font-family="Arial,sans-serif" font-size="34" font-weight="bold" fill="#fff">${initials || `J${index + 1}`}</text>`
    : `${style === "female" ? `<path d="M33 59Q26 13 64 16Q102 13 96 65L104 100H24Z" fill="${hair}"/>` : ""}<path d="M24 111Q28 85 64 85Q100 85 104 111" fill="hsl(${hue},65%,39%)"/><rect x="55" y="73" width="18" height="20" rx="8" fill="${skin}"/><ellipse cx="64" cy="54" rx="27" ry="33" fill="${skin}"/><path d="${style === "female" ? "M37 52Q28 17 64 17Q96 17 92 50Q74 37 63 29Q49 45 37 52Z" : "M37 46Q31 13 64 19Q96 17 92 47L83 36Q59 41 45 32Z"}" fill="${hair}"/><circle cx="54" cy="55" r="3" fill="#30251f"/><circle cx="74" cy="55" r="3" fill="#30251f"/><path d="M56 70Q64 77 72 70" fill="none" stroke="#754638" stroke-width="2.5" stroke-linecap="round"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><defs><clipPath id="c"><circle cx="64" cy="64" r="56"/></clipPath></defs><circle cx="64" cy="64" r="63" fill="#101722"/><circle cx="64" cy="64" r="59" fill="hsl(${hue},55%,45%)"/><g clip-path="url(#c)"><circle cx="64" cy="64" r="56" fill="hsl(${hue},35%,18%)"/>${portrait}</g><circle cx="64" cy="64" r="56" fill="none" stroke="#d5dce2" stroke-width="2"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
