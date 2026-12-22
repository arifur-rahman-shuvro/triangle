"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const EXT: Record<string, string> = { "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

export function AttachmentUpload({ questionId }: { questionId: string }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const upload = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    if (!file) return;
    const ext = EXT[file.type];
    if (!ext || file.size > 5 * 1024 * 1024) return setMsg("৫ MB-এর মধ্যে PDF, PNG, JPG বা WebP দিন।");
    setBusy(true); setMsg(null);
    const sb = createClient();
    const path = `${crypto.randomUUID()}.${ext}`;
    const up = await sb.storage.from("source-files").upload(path, file, { contentType: file.type });
    const ins = up.error ? null : await sb.from("question_attachments").insert({ question_id: questionId, path, name: file.name.slice(0, 150) });
    setBusy(false); input.value = "";
    if (up.error || ins?.error) setMsg("আপলোড হয়নি।"); else router.refresh();
  };
  return (
    <div className="mt-2">
      <input type="file" aria-label="সূত্র ফাইল" accept="application/pdf,image/png,image/jpeg,image/webp" disabled={busy} onChange={(e) => upload(e.target)} />
      {busy && <p role="status">আপলোড হচ্ছে…</p>}
      {msg && <p role="alert" className="text-danger">{msg}</p>}
    </div>
  );
}
