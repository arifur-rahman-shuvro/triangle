import type { SupabaseClient } from "@supabase/supabase-js";

/** Chapter/topic/board choices for the question editor (staff can read all versions via RLS). */
export async function loadQuestionChoices(supabase: SupabaseClient) {
  const [ch, tp, bd] = await Promise.all([
    supabase.from("chapters").select("id,number,name_bn,subjects(name_bn),papers(name_bn),syllabus_versions(label,track,status)").order("number"),
    supabase.from("topics").select("id,chapter_id,name_bn"),
    supabase.from("boards").select("id,name_bn").order("name_bn"),
  ]);
  type Row = { id: string; number: number; name_bn: string; subjects: { name_bn: string } | null; papers: { name_bn: string } | null;
    syllabus_versions: { label: string; track: string; status: string } | null };
  const chapters = ((ch.data ?? []) as unknown as Row[])
    .filter((c) => c.syllabus_versions?.status !== "archived")
    .map((c) => ({
      id: c.id,
      label: `${c.syllabus_versions?.track.toUpperCase()} · ${c.syllabus_versions?.label} · ${c.subjects?.name_bn}${c.papers ? ` · ${c.papers.name_bn}` : ""} · অধ্যায় ${c.number}: ${c.name_bn}`,
    }));
  return {
    chapters,
    topics: (tp.data ?? []).map((t) => ({ id: t.id as string, chapter_id: t.chapter_id as string, name: t.name_bn as string })),
    boards: (bd.data ?? []).map((b) => ({ id: b.id as string, name: b.name_bn as string })),
  };
}
