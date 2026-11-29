/**
 * Versiones viejas en tu otro dispositivo. Si la tablet todavía tiene la 1.4, al sincronizar manda tu diario sin lo
 * nuevo de la 1.5 (la lista de «para mañana», tus sueños y tus cápsulas del tiempo). Antes de usar lo que llega se
 * recupera eso de lo que ya había aquí, y las cápsulas de los dos lados se juntan: nada se pierde.
 */
import type { AppState, Capsule, Entry } from './types';

export function mergeCapsules(a: Capsule[] | undefined, b: Capsule[] | undefined): Capsule[] | undefined {
  if (!a && !b) return undefined;
  const out = new Map<string, Capsule>();
  for (const c of [...(a ?? []), ...(b ?? [])]) {
    const prev = out.get(c.id);
    out.set(c.id, prev ? { ...prev, ...c, ...(prev.read || c.read ? { read: prev.read ?? c.read } : {}) } : c);
  }
  return [...out.values()].sort((x, y) => x.at.localeCompare(y.at));
}

export function keepNewFields(remote: AppState, local: AppState | null | undefined): AppState {
  if (!local) return remote;
  let touched = false;
  const entries: Record<string, Entry> = { ...remote.entries };
  for (const [d, e] of Object.entries(remote.entries)) {
    const mine = local.entries[d];
    if (!mine) continue;
    let next = e;
    if (!e.todo && mine.todo) next = { ...next, todo: mine.todo };
    if (!e.dream && mine.dream) next = { ...next, dream: mine.dream };
    if (!e.noDream && mine.noDream) next = { ...next, noDream: true };
    if (next !== e) {
      entries[d] = next;
      touched = true;
    }
  }
  let capsules = remote.capsules;
  if (local.capsules?.length) {
    const merged = mergeCapsules(local.capsules, remote.capsules);
    if (JSON.stringify(merged) !== JSON.stringify(remote.capsules)) {
      capsules = merged;
      touched = true;
    }
  }
  return touched ? { ...remote, entries, ...(capsules ? { capsules } : {}) } : remote;
}
