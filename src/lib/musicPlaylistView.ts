import type { AccountPlaylist } from './musicAccountPlaylists';

export type PlaylistSort = 'provider' | 'az' | 'za';
export const PLAYLIST_PAGE_SIZE = 6;
const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase().trim();

// Pure, non-mutating view: no persistence of personal playlist data.
export function playlistView(playlists: readonly AccountPlaylist[], query: string, sort: PlaylistSort, requestedPage: number, locale = 'fr') {
  const terms = fold(query).split(/\s+/).filter(Boolean);
  const unique = [...new Map(playlists.map(p => [p.url, p])).values()];
  const filtered = unique.filter(p => terms.every(term => fold(p.name).includes(term)));
  if (sort !== 'provider') {
    const collator = new Intl.Collator(locale, { sensitivity: 'base', numeric: true });
    filtered.sort((a,b) => (sort === 'az' ? 1 : -1) * collator.compare(a.name,b.name));
  }
  const pages = Math.max(1, Math.ceil(filtered.length / PLAYLIST_PAGE_SIZE));
  const page = Math.max(0, Math.min(pages - 1, Number.isFinite(requestedPage) ? Math.floor(requestedPage) : 0));
  return { items: filtered.slice(page * PLAYLIST_PAGE_SIZE, (page + 1) * PLAYLIST_PAGE_SIZE), page, pages, total: filtered.length };
}
