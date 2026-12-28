import fs from 'node:fs';
import path from 'node:path';

// Match the localized WebP assets used by Games, without substituting another game.
export function wave61TickerFiles(id, dir = 'src/assets/tickers') {
  const base = path.join(dir, `ticker_${id}.webp`);
  const fr = path.join(dir, `ticker_${id}_fr.webp`);
  const en = path.join(dir, `ticker_${id}_en.webp`);
  const exists = file => fs.existsSync(file) && fs.statSync(file).isFile();
  const files = [base, fr, en].filter(exists);
  // A generic asset covers both languages; otherwise both localized assets are required.
  return { files, complete: exists(base) || (exists(fr) && exists(en)) };
}
