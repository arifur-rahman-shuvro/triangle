"use server";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import { normalizeStem, parseImport, type ImportItem } from "./importSchema";

export type RowReport = {
  index: number;
  status: "ok" | "error" | "duplicate" | "imported";
  messages: string[];
  stem: string;
  id?: string;
};
export type ImportState = {
  fatal?: string;
  mode?: "validate" | "import";
  rows?: RowReport[];
  summary?: { total: number; ok: number; errors: number; duplicates: number; imported: number };
};

const DUP_THRESHOLD = 0.9;

/**
 * Two-step bulk import. "validate" changes nothing. "import" re-validates on the server (never trusts the
 * previous validation) and saves every valid row through save_question, so all database rules still apply.
 * Imported questions are always drafts created by the importing staff member.
 */
export async function runImport(_: ImportState, form: FormData): Promise<ImportState> {
  const { supabase } = await requireRole(["super_admin", "academic_admin", "question_editor"]);
  const mode = form.get("mode") === "import" ? "import" : "validate";
  const versionId = String(form.get("version_id") ?? "");
  const allowDup = form.get("allow_duplicates") === "on";
  const parsed = parseImport(String(form.get("json") ?? ""));
  if ("fatal" in parsed) return { fatal: parsed.fatal };
  if (!versionId) return { fatal: "সিলেবাস সংস্করণ বেছে নিন" };

  const [ch, tp, bd] = await Promise.all([
    supabase.from("chapters").select("id,number,subjects(name_bn),papers(name_bn)").eq("syllabus_version_id", versionId),
    supabase.from("topics").select("id,chapter_id,name_bn,chapters!inner(syllabus_version_id)").eq("chapters.syllabus_version_id", versionId),
    supabase.from("boards").select("id,name_bn"),
  ]);
  if (ch.error) return { fatal: ch.error.message };
  type C = { id: string; number: number; subjects: { name_bn: string } | null; papers: { name_bn: string } | null };
  const chapters = (ch.data ?? []) as unknown as C[];
  const topics = (tp.data ?? []) as { id: string; chapter_id: string; name_bn: string }[];
  const boards = (bd.data ?? []) as { id: string; name_bn: string }[];

  const seen = new Map<string, number>();
  const rows: RowReport[] = [];
  const toSave: { rowIdx: number; payload: Record<string, unknown> }[] = [];

  for (const r of parsed.rows) {
    const rep: RowReport = { index: r.index + 1, status: "ok", messages: [...r.errors], stem: r.item?.stem_bn.slice(0, 80) ?? "" };
    rows.push(rep);
    if (!r.item) { rep.status = "error"; continue; }
    const it: ImportItem = r.item;

    const cands = chapters.filter((c) => c.number === it.chapter && c.subjects?.name_bn === it.subject
      && (!it.paper || c.papers?.name_bn === it.paper));
    if (cands.length === 0) rep.messages.push(`এই সংস্করণে "${it.subject}"${it.paper ? ` (${it.paper})` : ""} অধ্যায় ${it.chapter} পাওয়া যায়নি`);
    else if (cands.length > 1) rep.messages.push(`"${it.subject}" অধ্যায় ${it.chapter} একাধিক পত্রে আছে; paper উল্লেখ করুন`);
    const chapter = cands.length === 1 ? cands[0] : null;

    let topicId: string | null = null;
    if (it.topic && chapter) {
      const t = topics.find((x) => x.chapter_id === chapter.id && x.name_bn === it.topic);
      if (!t) rep.messages.push(`টপিক "${it.topic}" এই অধ্যায়ে নেই`); else topicId = t.id;
    }
    let boardId: string | null = null;
    if (it.board) {
      const b = boards.find((x) => x.name_bn === it.board);
      if (!b) rep.messages.push(`বোর্ড "${it.board}" তালিকায় নেই (আগে কারিকুলাম পেজে যোগ করুন)`); else boardId = b.id;
    }
    if (rep.messages.length) { rep.status = "error"; continue; }

    // Duplicates: inside this file, then against the existing bank.
    const norm = normalizeStem(it.stem_bn);
    const prior = seen.get(norm);
    seen.set(norm, r.index + 1);
    if (prior !== undefined) {
      rep.messages.push(`ফাইলের ${prior} নম্বর প্রশ্নের হুবহু একই`);
      if (!allowDup) { rep.status = "duplicate"; continue; }
    }
    const { data: sim } = await supabase.rpc("find_similar_questions", { _stem: it.stem_bn, _exclude: null, _threshold: DUP_THRESHOLD });
    if (Array.isArray(sim) && sim.length) {
      rep.messages.push(`প্রশ্নব্যাংকে প্রায় একই প্রশ্ন আছে (${Math.round(sim[0].similarity * 100)}% মিল)`);
      if (!allowDup) { rep.status = "duplicate"; continue; }
    }

    toSave.push({
      rowIdx: rows.length - 1,
      payload: {
        chapter_id: chapter!.id, topic_id: topicId, stem_bn: it.stem_bn, difficulty: it.difficulty ?? null,
        provenance: it.provenance, source_board_id: boardId, source_year: it.year ?? null, source_note: it.source_note ?? null,
        options: it.options, correct_label: it.correct, explanation_bn: it.explanation_bn ?? null, rationales: it.rationales ?? {},
      },
    });
  }

  if (mode === "import") {
    for (const s of toSave) {
      const { data, error } = await supabase.rpc("save_question", { p: s.payload });
      const rep = rows[s.rowIdx];
      if (error) { rep.status = "error"; rep.messages.push(error.message); }
      else { rep.status = "imported"; rep.id = data as string; }
    }
    revalidatePath("/admin/questions");
  }

  const count = (s: RowReport["status"]) => rows.filter((r) => r.status === s).length;
  return {
    mode, rows,
    summary: { total: rows.length, ok: count("ok"), errors: count("error"), duplicates: count("duplicate"), imported: count("imported") },
  };
}
