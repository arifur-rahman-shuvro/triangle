"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { QuestionImage } from "@/components/QuestionImage";

const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
const newName = (ext: string) => `${crypto.randomUUID()}.${ext}`;

/** Uploads straight to Storage (type, size and role are enforced there) and submits only the stored file name. */
export function ImageField({ initial }: { initial?: string | null }) {
  const [path, setPath] = useState(initial ?? "");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const upload = async (file?: File) => {
    if (!file) return;
    const ext = EXT[file.type];
    if (!ext) return setMsg("শুধু PNG, JPG বা WebP ছবি দিন।");
    if (file.size > 1024 * 1024) return setMsg("ছবি ১ MB-এর ছোট হতে হবে।");
    setBusy(true); setMsg(null);
    const name = newName(ext);
    const { error } = await createClient().storage.from("question-images").upload(name, file, { contentType: file.type, cacheControl: "31536000" });
    setBusy(false);
    if (error) setMsg("আপলোড হয়নি: " + error.message); else setPath(name);
  };
  return (
    <div className="space-y-2 text-sm">
      <input type="hidden" name="stem_image_path" value={path} />
      <label className="block"><span className="mb-1 block font-medium">চিত্র (ঐচ্ছিক, সর্বোচ্চ ১ MB)</span>
        <input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={(e) => upload(e.target.files?.[0])} /></label>
      {busy && <p role="status">আপলোড হচ্ছে…</p>}
      {msg && <p role="alert" className="text-danger">{msg}</p>}
      {path && <><QuestionImage path={path} /><button type="button" onClick={() => setPath("")} className="underline">চিত্র বাদ দিন</button></>}
    </div>
  );
}
