"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Volume2 } from "lucide-react";

const noop = () => () => {};

/** Uses the device's own voice (no paid service). Hidden where speech is unavailable. */
export function ReadAloud({ text }: { text: string }) {
  const ok = useSyncExternalStore(noop, () => "speechSynthesis" in window, () => false);
  const [msg, setMsg] = useState(false);
  useEffect(() => () => { if ("speechSynthesis" in window) window.speechSynthesis.cancel(); }, [text]);
  if (!ok) return null;
  const speak = () => {
    const s = window.speechSynthesis;
    s.cancel();
    const voices = s.getVoices();
    const voice = voices.find((v) => v.lang.toLowerCase().startsWith("bn"));
    if (voices.length && !voice) return setMsg(true);
    const u = new SpeechSynthesisUtterance(text.replace(/\$+/g, " "));
    u.lang = "bn-BD";
    if (voice) u.voice = voice;
    s.speak(u);
  };
  return (
    <span className="text-xs text-muted">
      <button type="button" onClick={speak} className="inline-flex h-9 items-center gap-1 underline"><Volume2 size={14} aria-hidden /> শুনুন</button>
      {msg && <span role="status"> — এই ডিভাইসে বাংলা কণ্ঠ নেই</span>}
    </span>
  );
}
