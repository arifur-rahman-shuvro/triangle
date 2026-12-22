export type PlanChapter = { id: string; label: string; answered: number; correct: number };

/** Splits unstarted and weak chapters over the weeks left. An estimate, not a promise. */
export function studyPlan(chapters: PlanChapter[], today: string, examDate: string) {
  const daysLeft = Math.round((Date.parse(examDate) - Date.parse(today)) / 86_400_000);
  if (!(daysLeft > 0)) return null;
  const weak = chapters.filter((c) => c.answered >= 5 && c.correct / c.answered < 0.6);
  const fresh = chapters.filter((c) => c.answered === 0);
  const queue = [...weak, ...fresh];
  // keep the last fifth of the time free for revision
  const weeks = Math.max(1, Math.floor((daysLeft * 0.8) / 7));
  const perWeek = Math.ceil(queue.length / weeks);
  return { daysLeft, weeks, weak: weak.length, fresh: fresh.length, thisWeek: queue.slice(0, perWeek), perWeek };
}

export function league(weekXp: number) {
  const tiers = [[1500, "হীরা"], [800, "সোনা"], [300, "রুপা"], [0, "ব্রোঞ্জ"]] as const;
  const i = tiers.findIndex(([min]) => weekXp >= min);
  return { name: tiers[i][1], next: i > 0 ? { name: tiers[i - 1][1], need: tiers[i - 1][0] - weekXp } : null };
}
