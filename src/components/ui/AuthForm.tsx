"use client";
import { useActionState } from "react";
import type { FormState } from "@/lib/auth/actions";

type Field = { name: string; label: string; type?: string; autoComplete?: string };

export function AuthForm({
  action, fields, submitLabel,
}: {
  action: (s: FormState, f: FormData) => Promise<FormState>;
  fields: Field[];
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="space-y-4" noValidate>
      {fields.map((f) => (
        <label key={f.name} className="block">
          <span className="mb-1 block text-sm font-medium">{f.label}</span>
          <input
            name={f.name}
            type={f.type ?? "text"}
            autoComplete={f.autoComplete}
            required
            className="h-12 w-full rounded-xl border border-line bg-surface px-4 text-base"
          />
        </label>
      ))}
      {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      {state.message && <p role="status" className="text-sm text-teal">{state.message}</p>}
      <button
        disabled={pending}
        className="h-12 w-full rounded-xl bg-brand font-semibold text-brand-ink transition active:scale-[0.98] disabled:opacity-60"
      >
        {pending ? "অপেক্ষা করুন…" : submitLabel}
      </button>
    </form>
  );
}
