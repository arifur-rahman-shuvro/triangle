import { requireRole } from "@/lib/auth/session";

export const metadata = { title: "অডিট লগ" };

export default async function AuditPage() {
  const { supabase } = await requireRole(["super_admin"]);
  const { data, error } = await supabase.from("audit_log")
    .select("id,actor_id,actor_roles,action,entity_type,entity_id,created_at").order("created_at", { ascending: false }).limit(100);
  return (
    <main>
      <h1 className="mb-4 text-2xl font-bold">অডিট লগ</h1>
      {error && <p role="alert" className="text-danger">{error.message}</p>}
      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="bg-surface-2 text-muted"><tr><th className="p-3">সময়</th><th className="p-3">কর্ম</th><th className="p-3">বিষয়</th><th className="p-3">কর্মী</th></tr></thead>
          <tbody>
            {data?.length ? data.map((r) => (
              <tr key={r.id} className="border-t border-line">
                <td className="p-3 whitespace-nowrap">{new Date(r.created_at).toLocaleString("bn-BD")}</td>
                <td className="p-3">{r.action}</td><td className="p-3">{r.entity_type}</td>
                <td className="p-3 text-muted">{(r.actor_roles as string[]).join(", ") || "—"}</td>
              </tr>)) : <tr><td colSpan={4} className="p-6 text-center text-muted">এখনো কোনো এন্ট্রি নেই।</td></tr>}
          </tbody>
        </table>
      </div>
    </main>
  );
}
