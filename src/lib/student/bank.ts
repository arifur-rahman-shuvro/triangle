export const PROVENANCE_LABEL: Record<string, string> = {
  board_exact: "হুবহু বোর্ড প্রশ্ন", board_style: "বোর্ড-ধাঁচের", admin_curated: "কিউরেটেড", adapted: "অভিযোজিত", ai_draft: "খসড়া",
};
export type BankItem = {
  id: string; stem: string; image: string | null; provenance: string; difficulty: number | null; board: string | null; year: number | null;
  source_note: string | null; chapter_number: number; chapter: string; topic: string | null; bookmarked: boolean; last_correct: boolean | null;
  options: { label: number; text_bn: string }[];
};
export type BankResult = { total: number; items: BankItem[] };
export type BankFilters = { boards: { id: string; name: string }[]; years: number[] };
export type Overview = {
  subject_id: string; name_bn: string;
  chapters: { id: string; number: number; name_bn: string; paper: string | null; question_count: number; topics: { id: string; name_bn: string; question_count: number }[] }[];
}[];
