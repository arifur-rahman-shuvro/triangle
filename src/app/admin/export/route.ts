import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";

export async function GET() {
  const { supabase } = await requireRole(["super_admin"]);
  const { data, error } = await supabase.rpc("admin_export_content");
  if (error) return NextResponse.json({ error: "export failed" }, { status: 500 });
  return new NextResponse(JSON.stringify(data), { headers: {
    "content-type": "application/json; charset=utf-8",
    "content-disposition": `attachment; filename="trivuz-content-${new Date().toISOString().slice(0, 10)}.json"`,
    "cache-control": "no-store",
  } });
}
