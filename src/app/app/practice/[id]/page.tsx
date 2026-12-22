import { notFound, redirect } from "next/navigation";
import { requireStudent } from "@/lib/auth/session";
import { Runner, type RunnerData } from "./Runner";

const EXAM_BUSY = "/app/mock?error=" + encodeURIComponent("পরীক্ষা চলাকালে অনুশীলন বা আগের উত্তর দেখা যায় না। আগে পরীক্ষাটি শেষ করুন।");
export const metadata = { title: "অনুশীলন সেশন" };

export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await requireStudent();
  const { data, error } = await supabase.rpc("get_practice_session", { _id: id });
  if (error?.message === "exam_in_progress") redirect(EXAM_BUSY);
  if (error || !data) notFound();
  const d = data as RunnerData;
  if (d.session.status === "completed") redirect(`/app/practice/${id}/result`);
  return <Runner id={id} data={d} />;
}
