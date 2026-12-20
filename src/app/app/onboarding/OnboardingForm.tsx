"use client";
import { useActionState, useState } from "react";
import { saveOnboarding } from "@/lib/auth/onboarding";
import { BOARDS, GROUPS, TRACKS } from "@/lib/reference";

const select = "h-12 w-full rounded-xl border border-line bg-surface px-3 text-base";

export function OnboardingForm() {
  const [state, action, pending] = useActionState(saveOnboarding, {});
  const [track, setTrack] = useState<"ssc" | "hsc">("ssc");
  const classes = TRACKS.find((t) => t.value === track)!.classes;
  const thisYear = new Date().getFullYear();
  return (
    <form action={action} className="space-y-4">
      <fieldset className="grid grid-cols-2 gap-3">
        <legend className="mb-2 text-sm font-medium">পরীক্ষার ধরন</legend>
        {TRACKS.map((t) => (
          <label key={t.value}
            className="flex h-12 cursor-pointer items-center justify-center rounded-xl border border-line bg-surface font-semibold has-[:checked]:border-brand has-[:checked]:bg-brand/10">
            <input type="radio" name="track" value={t.value} checked={track === t.value}
              onChange={() => setTrack(t.value)} className="sr-only" />
            {t.label}
          </label>
        ))}
      </fieldset>
      <label className="block"><span className="mb-1 block text-sm font-medium">শ্রেণি</span>
        <select name="class_level" className={select} defaultValue={classes[0]} key={track}>
          {classes.map((c) => <option key={c} value={c}>{c}</option>)}
        </select></label>
      <label className="block"><span className="mb-1 block text-sm font-medium">বিভাগ</span>
        <select name="group_name" className={select}>{GROUPS.map((g) => <option key={g}>{g}</option>)}</select></label>
      <label className="block"><span className="mb-1 block text-sm font-medium">বোর্ড</span>
        <select name="board" className={select}>{BOARDS.map((b) => <option key={b}>{b}</option>)}</select></label>
      <label className="block"><span className="mb-1 block text-sm font-medium">পরীক্ষার বছর</span>
        <select name="exam_year" className={select} defaultValue={thisYear + 1}>
          {[0, 1, 2, 3].map((i) => <option key={i} value={thisYear + i}>{thisYear + i}</option>)}
        </select></label>
      <label className="block"><span className="mb-1 block text-sm font-medium">প্রতিদিনের লক্ষ্য (ঐচ্ছিক, প্রশ্ন সংখ্যা)</span>
        <input name="daily_goal" type="number" min={1} max={500} inputMode="numeric" className={select} /></label>
      {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      <button disabled={pending}
        className="h-12 w-full rounded-xl bg-brand font-semibold text-brand-ink disabled:opacity-60">
        {pending ? "সংরক্ষণ হচ্ছে…" : "শুরু করি"}
      </button>
    </form>
  );
}
