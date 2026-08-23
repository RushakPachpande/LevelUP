export interface DrawableQuestion {
  id: string;
  passageId: string | null;
  sortOrder: number;
}

type Unit<T> = { kind: 'solo' | 'group'; items: T[] };

function sortGroup<T extends DrawableQuestion>(items: T[]): T[] {
  return [...items].sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
}

export function selectAttemptQuestions<T extends DrawableQuestion>(
  bank: T[],
  quota: number,
  shuffleEnabled: boolean,
  shuffleFn: <X>(items: X[]) => X[],
): T[] {
  const standalones = bank.filter((q) => !q.passageId);
  const grouped = new Map<string, T[]>();
  for (const q of bank) {
    if (!q.passageId) continue;
    const list = grouped.get(q.passageId) ?? [];
    list.push(q);
    grouped.set(q.passageId, list);
  }

  const soloItems = shuffleEnabled ? shuffleFn(standalones) : standalones;
  let groups = [...grouped.values()].map((g) => {
    const ordered = sortGroup(g);
    return shuffleEnabled ? shuffleFn(ordered) : ordered;
  });
  if (shuffleEnabled) groups = shuffleFn(groups);

  const units: Unit<T>[] = [
    ...soloItems.map((q) => ({ kind: 'solo' as const, items: [q] })),
    ...groups.map((items) => ({ kind: 'group' as const, items })),
  ];
  const drawOrder = shuffleEnabled ? shuffleFn(units) : units;

  const picked: Unit<T>[] = [];
  let count = 0;
  for (const unit of drawOrder) {
    if (count >= quota) break;
    if (count + unit.items.length > quota) continue;
    picked.push(unit);
    count += unit.items.length;
  }

  const solos = picked.filter((u) => u.kind === 'solo').flatMap((u) => u.items);
  const groupItems = picked.filter((u) => u.kind === 'group').flatMap((u) => u.items);
  return [...solos, ...groupItems];
}
