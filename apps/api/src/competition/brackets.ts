export type Entrant = { id: string; seed: number };
export type Pair = { aId: string; bId: string; group?: number | null; slot?: number };
export type Finished = Pair & { winnerId: string | null; outcome: string };
type Stage = { kind: 'ELIMINATION' | 'LEAGUE' | 'GROUPS'; pairs: Pair[] };

function matchSeeds(entries: Entrant[]) {
  return entries.slice(0, Math.floor(entries.length / 2)).map((entry, i) => ({
    aId: entry.id, bId: entries[entries.length - 1 - i]!.id,
  }));
}

function elimination(entries: Entrant[]) {
  const power = 2 ** Math.ceil(Math.log2(entries.length));
  return matchSeeds(entries.slice(power - entries.length));
}

function roundRobin(entries: Entrant[], group?: number) {
  const pairs: Pair[] = [];
  // Circle rotation ensures no player has two matches in the same time slot.
  let ring = entries.length % 2 ? [...entries, null] : [...entries];
  for (let i = 0; i < ring.length - 1; i++) {
    const midpoint = ring.length / 2;
    for (let j = 0; j < midpoint; j++) {
      const a = ring[j], b = ring[ring.length - 1 - j];
      if (a && b) pairs.push({ aId: a.id, bId: b.id, slot: i, ...(group === undefined ? {} : { group }) });
    }
    ring = [ring[0]!, ring.at(-1)!, ...ring.slice(1, -1)];
  }
  return pairs;
}

function pools(entries: Entrant[]) {
  const count = Math.max(2, Math.ceil(entries.length / 4));
  const groups = Array.from({ length: count }, () => [] as Entrant[]);
  for (const [index, entry] of entries.entries()) groups[index % count]!.push(entry);
  return groups;
}

function standings(entries: Entrant[], matches: Finished[]) {
  const points = new Map<string, number>();
  for (const match of matches) {
    if (match.winnerId) points.set(match.winnerId, (points.get(match.winnerId) ?? 0) + 2);
    if (match.outcome === 'DRAW') {
      for (const id of [match.aId, match.bId]) points.set(id, (points.get(id) ?? 0) + 1);
    }
  }
  return [...entries].sort((a, b) => (points.get(b.id) ?? 0) - (points.get(a.id) ?? 0) || a.seed - b.seed);
}

export function nextStage(format: string, entries: Entrant[], history: Finished[]): Stage | { winner: string } {
  if (!history.length) {
    if (format === 'ROUND_ROBIN') return { kind: 'LEAGUE', pairs: roundRobin(entries) };
    if (format === 'GROUPS') return { kind: 'GROUPS', pairs: pools(entries).flatMap(roundRobin) };
    return { kind: 'ELIMINATION', pairs: elimination(entries) };
  }
  if (format === 'ROUND_ROBIN') return { winner: standings(entries, history)[0]!.id };

  const isGroup = format === 'GROUPS';
  const playoff = history.filter((match) => match.group === null || match.group === undefined);
  const bracket = isGroup
    ? pools(entries).flatMap((group, i) =>
        standings(group, history.filter((match) => match.group === i)).slice(0, 2),
      ).sort((a, b) => a.seed - b.seed)
    : entries;
  const losses = new Map<string, number>();
  for (const { aId, bId, winnerId } of playoff) {
    if (winnerId) {
      const loser = aId === winnerId ? bId : aId;
      losses.set(loser, (losses.get(loser) ?? 0) + 1);
    }
  }
  const remaining = bracket.filter((entry) => (losses.get(entry.id) ?? 0) < (format === 'DOUBLE' ? 2 : 1));
  if (remaining.length === 1) return { winner: remaining[0]!.id };

  if (format === 'DOUBLE' && remaining.length > 2) {
    return { kind: 'ELIMINATION', pairs: [
      ...matchSeeds(remaining.filter((entry) => !losses.has(entry.id))),
      ...matchSeeds(remaining.filter((entry) => losses.get(entry.id) === 1)),
    ] };
  }
  return { kind: 'ELIMINATION', pairs: elimination(remaining) };
}
