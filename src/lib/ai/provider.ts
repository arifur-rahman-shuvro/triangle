/**
 * Seam for a future AI provider. Nothing calls a paid API today.
 * Rules any implementation must keep: output is a DRAFT only; it may not publish, set sources, or change answer keys
 * (the database also refuses to publish `ai_draft` questions).
 */
export type AIDraftRequest = { feature: "question_draft" | "explanation_draft" | "study_hint"; input: string };
export type AIResult = { ok: true; draft: string } | { ok: false; reason: "disabled" };
export interface AIProvider { draft(request: AIDraftRequest): Promise<AIResult> }
export const nullProvider: AIProvider = { draft: async () => ({ ok: false, reason: "disabled" }) };
