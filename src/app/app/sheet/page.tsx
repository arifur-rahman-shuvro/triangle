import { requireStudent } from "@/lib/auth/session";
import { RichText } from "@/components/RichText";
import { QuestionImage } from "@/components/QuestionImage";
import { PrintButton } from "./PrintButton";

export const metadata = { title: "প্রিন্ট প্রশ্নপত্র" };
const LABEL = ["", "ক", "খ", "গ", "ঘ", "ঙ", "চ"];

/** The questions of one of the student's own practice sessions, without answers. */
export default async function Sheet({ searchParams }: { searchParams: Promise<{ session?: string }> }) {
  const { session } = await searchParams;
  const { supabase } = await requireStudent();
  const { data } = /^[0-9a-f-]{36}$/i.test(session ?? "") ? await supabase.rpc("get_practice_session", { _id: session }) : { data: null };
  const qs = (data as { questions?: { id: string; stem_bn: string; stem_image_path: string | null; options: { label: number; text_bn: string }[] }[] } | null)?.questions;
  if (!qs) return <main className="px-5 py-4 text-sm">প্রশ্নপত্র পাওয়া যায়নি।</main>;
  return (
    <main className="space-y-4 px-5 py-4 print:p-0">
      <div className="flex items-center justify-between"><h1 className="text-xl font-bold">ত্রিভুজ — অনুশীলন পত্র</h1><PrintButton /></div>
      <p className="text-sm">নাম: ______________ তারিখ: ________</p>
      <ol className="space-y-4">{qs.map((q, n) => (
        <li key={q.id} className="break-inside-avoid text-sm">
          <p className="font-medium">{n + 1}. <RichText text={q.stem_bn} /></p>
          <QuestionImage path={q.stem_image_path} />
          <ul className="grid grid-cols-2 gap-x-4">{q.options.map((o) => <li key={o.label}>{LABEL[o.label]}. <RichText text={o.text_bn} /></li>)}</ul>
        </li>))}</ol>
    </main>
  );
}
