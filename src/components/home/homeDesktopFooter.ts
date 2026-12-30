/** PC-only Home presentation. The global responsive device is a layout size,
 * not a hardware identity: a PC in a narrow iframe can be "tablet"/"phone".
 * A touchscreen PC is still a PC; iPad desktop browsing is not. */
export function isDesktopHomeFooter(input: {
  landscape: boolean;
  compact: boolean;
  userAgent: string;
  platform: string;
  touchPoints: number;
  device: string;
  finePointer: boolean;
}): boolean {
  const {landscape, compact, userAgent, platform, touchPoints, device, finePointer} = input;
  if (!landscape || compact || device === "tv") return false;
  if (/smart[- ]?tv|tizen|web0s|webos|netcast|hbbtv|viera|bravia|googletv|appletv|aft[bmstka]|aquos/i.test(userAgent)) return false;
  if (/android|iphone|ipad|ipod|mobile|windows phone/i.test(userAgent)) return false;
  if (/mac/i.test(platform) && touchPoints > 1) return false;
  if (/windows|win32|win64|macintosh|macintel|cros|x11|linux/i.test(userAgent + " " + platform)) return true;
  return device === "desktop" || (finePointer && touchPoints === 0);
}
