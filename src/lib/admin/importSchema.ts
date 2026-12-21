import { z } from "zod";

export const MAX_ROWS = 200;
const PROVENANCE = ["board_exact", "board_style", "admin_curated", "adapted", "ai_draft"] as const;

export const itemSchema = z.object({
  subject: z.string().trim().min(1, "subject আবশ্যক"),
  paper: z.string().trim().optional(),
  chapter: z.number().int().min(1, "chapter অধ্যায় নম্বর (১ বা বেশি)"),
  topic: z.string().trim().optional(),
  stem_bn: z.string().trim().min(3, "stem_bn খুব ছোট").max(4000, "stem_bn ৪০০০ অক্ষরের বেশি"),
  options: z.array(z.string().trim().min(1, "খালি অপশন")).min(2, "কমপক্ষে ২টি অপশন").max(6, "সর্বোচ্চ ৬টি অপশন"),
  correct: z.number().int().min(1, "correct ১ থেকে শুরু"),
  explanation_bn: z.string().max(4000).optional(),
  rationales: z.record(z.string(), z.string().max(1000)).optional(),
  difficulty: z.number().int().min(1).max(3).optional(),
  provenance: z.enum(PROVENANCE).default("admin_curated"),
  board: z.string().trim().optional(),
  year: z.number().int().min(1990).max(2100).optional(),
  source_note: z.string().max(500).optional(),
}).superRefine((d, ctx) => {
  if (d.correct > d.options.length) ctx.addIssue({ code: "custom", path: ["correct"], message: "correct অপশন সংখ্যার চেয়ে বড়" });
  if (d.provenance === "board_exact" && (!d.board || !d.year))
    ctx.addIssue({ code: "custom", path: ["provenance"], message: "board_exact-এ board ও year আবশ্যক" });
  if (d.provenance !== "board_exact" && (d.board || d.year))
    ctx.addIssue({ code: "custom", path: ["provenance"], message: "board/year শুধু board_exact প্রশ্নে চলবে; অন্যথায় source_note ব্যবহার করুন" });
  for (const k of Object.keys(d.rationales ?? {})) {
    const n = Number(k);
    if (!Number.isInteger(n) || n < 1 || n > d.options.length)
      ctx.addIssue({ code: "custom", path: ["rationales", k], message: `rationales কী "${k}" অপশনের সাথে মেলে না` });
  }
});
export type ImportItem = z.infer<typeof itemSchema>;

export type ParsedRow = { index: number; item?: ImportItem; errors: string[] };
export type ParseResult = { fatal: string } | { rows: ParsedRow[] };

/** Accepts either `[ ... ]` or `{ "questions": [ ... ] }`. Each row is validated independently. */
export function parseImport(text: string): ParseResult {
  let json: unknown;
  try { json = JSON.parse(text); } catch (e) { return { fatal: `JSON পড়া যায়নি: ${(e as Error).message}` }; }
  const arr = Array.isArray(json) ? json : (json as { questions?: unknown })?.questions;
  if (!Array.isArray(arr)) return { fatal: 'JSON অবশ্যই একটি তালিকা, অথবা { "questions": [ … ] } হতে হবে' };
  if (arr.length === 0) return { fatal: "কোনো প্রশ্ন নেই" };
  if (arr.length > MAX_ROWS) return { fatal: `একবারে সর্বোচ্চ ${MAX_ROWS}টি প্রশ্ন ইম্পোর্ট করা যায়` };
  const rows = arr.map((raw, index): ParsedRow => {
    const r = itemSchema.safeParse(raw);
    return r.success ? { index, item: r.data, errors: [] }
      : { index, errors: r.error.issues.map((i) => `${i.path.join(".") || "প্রশ্ন"}: ${i.message}`) };
  });
  return { rows };
}

export const normalizeStem = (s: string) => s.toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, "");
