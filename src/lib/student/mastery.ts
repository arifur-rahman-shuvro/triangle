/** Estimated chapter level. No percentage or verdict below the minimum sample. */
export function level(answered: number, correct: number, days: number) {
  if (answered < 5) return { label: "তথ্য কম", cls: "text-muted", percent: null };
  const rate = correct / answered;
  const percent = Math.round(rate * 100);
  if (rate < 0.6) return { label: "দুর্বল (আনুমানিক)", cls: "text-danger", percent };
  if (rate >= 0.8 && answered >= 10 && days >= 2) return { label: "আয়ত্তে (আনুমানিক)", cls: "text-teal", percent };
  return { label: "চলমান", cls: "text-muted", percent };
}
