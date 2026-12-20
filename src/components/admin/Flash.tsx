export function Flash({ error, ok }: { error?: string; ok?: string }) {
  if (!error && !ok) return null;
  return (
    <p role={error ? "alert" : "status"}
      className={`mb-4 rounded-xl border px-4 py-3 text-sm ${error ? "border-danger/40 text-danger" : "border-teal/40 text-teal"}`}>
      {error ?? ok}
    </p>
  );
}
export const input = "h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm";
export const btn = "h-11 rounded-xl bg-brand px-4 text-sm font-semibold text-brand-ink";
export const btnGhost = "h-11 rounded-xl border border-line px-4 text-sm";
