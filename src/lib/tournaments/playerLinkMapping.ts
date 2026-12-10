/** Project a saved X01 match into fixture identities without touching History.
 * Remap both ID-keyed dictionaries and ID values in a single pass (including swaps).
 */
export function projectLinkedPlayers(record: any, sourceA: string, sourceB: string, targetA: string, targetB: string, nameA: string, nameB: string): any {
  const ids = [sourceA, sourceB, targetA, targetB];
  if (ids.some(id => typeof id !== 'string' || !id.trim()) || sourceA === sourceB || targetA === targetB) throw Error('Correspondance des deux joueurs invalide.');
  const players = record?.players;
  if (!Array.isArray(players) || players.length !== 2 || ![sourceA, sourceB].every(id => players.some(p => String(p?.id) === id))) throw Error('Les deux joueurs sources doivent appartenir à la partie originale.');
  const mapping = new Map([[sourceA, targetA], [sourceB, targetB]]);
  const names = new Map([[sourceA, nameA], [sourceB, nameB]]);
  const seen = new WeakMap<object, any>();
  function project(value: any): any {
    if (typeof value === 'string') return mapping.get(value) ?? value;
    if (value === null || typeof value !== 'object') return value;
    if (seen.has(value)) return seen.get(value);
    if (Array.isArray(value)) {
      const out: any[] = []; seen.set(value, out);
      for (const item of value) out.push(project(item));
      return out;
    }
    const out: Record<string, any> = {}; seen.set(value, out);
    const identity = [value.playerId, value.participantId, value.profileId, value.pid, value.id].find(id => typeof id === 'string' && names.has(id));
    for (const [key, item] of Object.entries(value)) {
      const mappedKey = mapping.get(key) ?? key;
      if (Object.prototype.hasOwnProperty.call(out, mappedKey)) throw Error('Collision des identifiants dans les statistiques de la partie.');
      const projected = identity && ['name', 'displayName', 'nickname'].includes(key) && typeof item === 'string' ? names.get(identity) : project(item);
      Object.defineProperty(out, mappedKey, {value: projected, enumerable: true, writable: true, configurable: true});
    }
    return out;
  }
  const result = project(record);
  // The original history ID is not a participant ID and must remain stable.
  result.id = record.id;
  return result;
}
