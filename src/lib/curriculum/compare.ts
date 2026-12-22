export type Ch = { id: string; origin_chapter_id: string | null; number: number; name_bn: string; topics: string[] };

/** Differences from `before` to `after`, following chapter lineage set by cloning. */
export function compareVersions(before: Ch[], after: Ch[]) {
  const old = new Map(before.map((c) => [c.id, c]));
  const kept = new Set<string>();
  const added: string[] = [], changed: string[] = [];
  for (const c of after) {
    const o = c.origin_chapter_id ? old.get(c.origin_chapter_id) : undefined;
    if (!o) { added.push(`অধ্যায় ${c.number}: ${c.name_bn}`); continue; }
    kept.add(o.id);
    const parts: string[] = [];
    if (o.name_bn !== c.name_bn) parts.push(`নাম “${o.name_bn}” → “${c.name_bn}”`);
    if (o.number !== c.number) parts.push(`নম্বর ${o.number} → ${c.number}`);
    const plus = c.topics.filter((t) => !o.topics.includes(t)), minus = o.topics.filter((t) => !c.topics.includes(t));
    if (plus.length) parts.push(`নতুন টপিক: ${plus.join(", ")}`);
    if (minus.length) parts.push(`বাদ টপিক: ${minus.join(", ")}`);
    if (parts.length) changed.push(`${c.name_bn} — ${parts.join("; ")}`);
  }
  const removed = before.filter((c) => !kept.has(c.id)).map((c) => `অধ্যায় ${c.number}: ${c.name_bn}`);
  return { added, removed, changed };
}
