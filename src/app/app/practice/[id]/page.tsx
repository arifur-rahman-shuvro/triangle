import { notFound, redirect } from "next/navigation";
import { requireStudent } from "@/lib/auth/session";
import { Runner, type RunnerData } from "./Runner";

export const metadata = { title: "অনুশীলন সেশন" };

export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await requireStudent();
  const { data, error } = await supabase.rpc("get_practice_session", { _id: id });
  if (error || !data) notFound();
  const d = data as RunnerData;
  if (d.session.status === "completed") redirect(`/app/practice/${id}/result`);
  return <Runner id={id} data={d} />;
}
